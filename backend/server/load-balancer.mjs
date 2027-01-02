/**
 * server/load-balancer.mjs   (npm start)
 *
 * The front door of the backend. Starts several backend processes and
 * shares requests between them:
 *
 *  - each request goes to the process with the fewest requests under way
 *  - a process that crashes or stops answering is replaced; the others
 *    carry on
 *  - public lists are answered from a short cache (public-cache.mjs)
 *  - floods are turned away before they reach the app or the database
 *
 * GET /lb-status from this computer shows what each process is doing.
 */

import { fork } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cacheKey, isPublicPath, PublicCache } from "./public-cache.mjs";
import { RateLimiter } from "./rate-limit.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
try {
  process.loadEnvFile(path.join(root, ".env"));
} catch {
  // No .env file: the variables come from the hosting service.
}

const num = (name, fallback) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
const HOST = process.env.BACKEND_HOST || "127.0.0.1";
const PORT = num("BACKEND_PORT", 4000);
const WORKERS = num(
  "BACKEND_WORKERS",
  Math.min(8, Math.max(2, Math.floor(os.availableParallelism() / 2)))
);
const MAX_BODY = 6 * 1024 * 1024;
/** Requests under way at once before new ones are asked to retry. */
const MAX_IN_FLIGHT = num("MAX_IN_FLIGHT", 2000);
const UPSTREAM_TIMEOUT_MS = 60_000;

if (!fs.existsSync(path.join(root, ".next", "BUILD_ID"))) {
  console.error("No build found. Run `npm run build` first, then `npm start`.");
  process.exit(1);
}
for (const name of [
  "NEXTAUTH_SECRET",
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
]) {
  if (!process.env[name]) {
    console.error(`Missing ${name} in backend/.env (see .env.example).`);
    process.exit(1);
  }
}

// ── Limits ────────────────────────────────────────────────────────────────
// A whole campus can share one address, so the per-address limits are only
// there to stop floods. Password guessing is limited per account inside the
// app (lib/security/login-limit.ts).
const perSession = new RateLimiter(num("LIMIT_PER_SESSION", 600));
const perAddress = new RateLimiter(num("LIMIT_PER_ADDRESS", 20_000));
const authPerAddress = new RateLimiter(num("LIMIT_AUTH_PER_ADDRESS", 600));
const chatPerAddress = new RateLimiter(num("LIMIT_CHAT_PER_ADDRESS", 200));

const isAuthAttempt = (req, p) =>
  (req.method === "POST" &&
    (p === "/api/auth/callback/credentials" || p === "/api/auth/register")) ||
  (req.method === "PATCH" && p === "/api/me/password");

function addressOf(req) {
  const remote = req.socket.remoteAddress ?? "unknown";
  // Only our own frontend / proxy on this machine or network may say who
  // the visitor is. The last entry is the one it added itself.
  const local =
    /^(::1|(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.))/;
  if (!local.test(remote)) return remote;
  const list = String(req.headers["x-forwarded-for"] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return list[list.length - 1] ?? remote;
}

function sessionOf(req) {
  const m =
    /(?:^|;\s*)(?:__Secure-)?next-auth\.session-token(?:\.0)?=([^;]+)/.exec(
      req.headers.cookie ?? ""
    );
  return m ? createHash("sha256").update(m[1]).digest("base64") : null;
}

function overLimit(req, pathname) {
  const address = addressOf(req);
  const session = sessionOf(req);
  if (!perAddress.allow(address)) return true;
  if (session && !perSession.allow(session)) return true;
  if (isAuthAttempt(req, pathname) && !authPerAddress.allow(address))
    return true;
  return pathname === "/api/equinox/chat" && !chatPerAddress.allow(address);
}

// ── Backend processes ─────────────────────────────────────────────────────
const agent = new http.Agent({
  keepAlive: true,
  maxSockets: 512,
  maxFreeSockets: 128,
});
/** @type {{slot:number, child:any, port:number|null, up:boolean, inFlight:number, served:number, misses:number, startedAt:number, restarts:number}[]} */
const workers = [];
let stopping = false;

function startWorker(slot, restarts = 0) {
  const child = fork(path.join(here, "worker.mjs"), {
    cwd: root,
    env: { ...process.env, NODE_ENV: "production" },
  });
  const w = {
    slot,
    child,
    port: null,
    up: false,
    inFlight: 0,
    served: 0,
    misses: 0,
    startedAt: Date.now(),
    restarts,
  };
  workers[slot] = w;
  child.on("message", (m) => {
    if (!m?.ready) return;
    w.port = m.port;
    w.up = true;
    if (workers.every((x) => x.up) && !stopping)
      console.log(`[lb] ${workers.length} backend processes ready`);
  });
  child.on("error", (err) => console.error(`[lb] process ${slot}:`, err));
  child.on("exit", (code) => {
    w.up = false;
    if (stopping) return;
    // Wait longer each time it dies soon after starting.
    const quick = Date.now() - w.startedAt < 30_000;
    const tries = quick ? restarts + 1 : 1;
    const wait = Math.min(500 * 2 ** (tries - 1), 30_000);
    console.error(
      `[lb] process ${slot} stopped (${code}); restarting in ${wait} ms`
    );
    setTimeout(() => !stopping && startWorker(slot, tries), wait);
  });
}

/** A process that hangs is as bad as one that crashed: replace it. */
function checkHealth() {
  for (const w of workers) {
    if (!w.port || w.child.exitCode !== null) continue;
    const req = http.get(
      {
        host: "127.0.0.1",
        port: w.port,
        path: "/api/health?live",
        timeout: 5000,
      },
      (res) => {
        res.resume();
        w.misses = 0;
        w.up = true;
      }
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", () => {
      w.misses += 1;
      if (w.misses >= 2) w.up = false;
      if (w.misses >= 6) w.child.kill("SIGKILL");
    });
  }
}

let turn = 0;
function pickWorker(skip) {
  let best = null;
  turn += 1;
  for (let i = 0; i < workers.length; i++) {
    const w = workers[(turn + i) % workers.length];
    if (!w.up || skip.has(w)) continue;
    if (!best || w.inFlight < best.inFlight) best = w;
  }
  return best;
}

/** One account's sign-ins always reach the same process (login limits). */
function workerForEmail(body, skip) {
  const email = (new URLSearchParams(body.toString()).get("email") ?? "")
    .trim()
    .toLowerCase();
  const live = workers.filter((w) => w.up && !skip.has(w));
  if (!live.length) return null;
  const n = createHash("sha256").update(email).digest().readUInt32BE(0);
  const home = workers[n % workers.length];
  return live.includes(home) ? home : live[n % live.length];
}

// ── Forwarding ────────────────────────────────────────────────────────────
const HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

function cleanHeaders(raw) {
  const out = {};
  for (const [k, v] of Object.entries(raw)) if (!HOP.has(k)) out[k] = v;
  return out;
}

function readBody(req) {
  return new Promise((ok, fail) => {
    const parts = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        fail(Object.assign(new Error("too large"), { status: 413 }));
        req.resume();
      } else parts.push(c);
    });
    req.on("end", () => ok(Buffer.concat(parts)));
    req.on("aborted", () => fail(new Error("client left")));
    req.on("error", fail);
  });
}

/** Send to one process; resolves with its reply stream. */
function send(w, req, body, signal) {
  return new Promise((ok, fail) => {
    const headers = cleanHeaders(req.headers);
    if (body) headers["content-length"] = String(body.length);
    // Lets each process drop its shared reads after a change
    // (lib/shared-read.ts). Overwrites anything the caller sent.
    headers["x-ems-version"] = String(cache.version);
    w.inFlight += 1;
    let open = true;
    const done = () => {
      if (open) w.inFlight -= 1;
      open = false;
    };
    const up = http.request(
      {
        agent,
        host: "127.0.0.1",
        port: w.port,
        method: req.method,
        path: req.url,
        headers,
        timeout: UPSTREAM_TIMEOUT_MS,
        signal,
      },
      (res) => {
        w.served += 1;
        res.on("close", done);
        ok(res);
      }
    );
    up.on("timeout", () => up.destroy(new Error("backend timeout")));
    up.on("error", (err) => {
      done();
      fail(err);
    });
    up.end(body ?? undefined);
  });
}

/**
 * Try another process when one can't be reached. A change (POST…) is only
 * repeated if the first process never got it.
 */
async function forward(req, body, signal, byEmail = false) {
  const tried = new Set();
  for (;;) {
    const w = byEmail ? workerForEmail(body, tried) : pickWorker(tried);
    if (!w)
      throw Object.assign(new Error("no backend process"), { status: 503 });
    try {
      return await send(w, req, body, signal);
    } catch (err) {
      tried.add(w);
      const safe = req.method === "GET" || req.method === "HEAD";
      if (signal?.aborted || !(safe || err.code === "ECONNREFUSED")) throw err;
    }
  }
}

const cache = new PublicCache(num("PUBLIC_CACHE_SECONDS", 10));

/** Changes that can't alter anything public. */
const PRIVATE_CHANGE =
  /^\/api\/(auth\/(?!register)|equinox\/|announcements\/read|me\/notifications)|^\/sb\//;

const counts = { requests: 0, limited: 0, failed: 0 };
let inFlight = 0;

function reply(res, status, body, headers = {}) {
  if (res.headersSent) return res.destroy();
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(body));
}

function status() {
  return {
    ok: workers.some((w) => w.up),
    inFlight,
    ...counts,
    cache: cache.stats,
    processes: workers.map((w) => ({
      slot: w.slot,
      pid: w.child.pid,
      up: w.up,
      inFlight: w.inFlight,
      served: w.served,
    })),
  };
}

const server = http.createServer(async (req, res) => {
  const pathname = req.url.split("?", 1)[0];
  if (pathname === "/lb-status") {
    const direct =
      /^(::1|(::ffff:)?127\.)/.test(req.socket.remoteAddress ?? "") &&
      !req.headers["x-forwarded-for"];
    return direct ? reply(res, 200, status()) : reply(res, 404, {});
  }
  if (!pathname.startsWith("/api/") && !pathname.startsWith("/sb/"))
    return reply(res, 404, { error: "Not found" });

  counts.requests += 1;
  if (overLimit(req, pathname)) {
    counts.limited += 1;
    return reply(
      res,
      429,
      { error: "Too many requests. Wait a minute and try again." },
      { "retry-after": "60" }
    );
  }
  if (inFlight >= MAX_IN_FLIGHT) {
    counts.limited += 1;
    return reply(
      res,
      503,
      { error: "The site is very busy. Try again in a moment." },
      { "retry-after": "5" }
    );
  }

  inFlight += 1;
  res.on("close", () => (inFlight -= 1));
  // Stop working for visitors who left.
  const gone = new AbortController();
  res.on("close", () => !res.writableFinished && gone.abort());

  try {
    const read = req.method === "GET" || req.method === "HEAD";
    if (req.method === "GET" && isPublicPath(pathname)) {
      const kept = await cache.get(cacheKey(req), async () => {
        // Shared by everyone waiting, so not tied to one visitor leaving,
        // and sent without that visitor's cookies.
        const { cookie: _cookie, ...headers } = req.headers;
        const up = await forward({ method: "GET", url: req.url, headers });
        const parts = [];
        for await (const c of up) parts.push(c);
        return {
          status: up.statusCode,
          headers: cleanHeaders(up.headers),
          body: Buffer.concat(parts),
        };
      });
      res.writeHead(kept.status, {
        ...kept.headers,
        "content-length": kept.body.length,
      });
      return res.end(kept.body);
    }

    const size = Number(req.headers["content-length"] ?? 0);
    // Read a slightly too large upload to its end, or the browser sees a
    // broken connection instead of the message. Huge ones are cut off.
    if (size > MAX_BODY && size <= 4 * MAX_BODY) {
      req.resume();
      await once(req, "end");
    }
    if (size > MAX_BODY)
      throw Object.assign(new Error("too large"), { status: 413 });
    const body = read ? null : await readBody(req);
    const byEmail =
      req.method === "POST" && pathname === "/api/auth/callback/credentials";
    const up = await forward(req, body, gone.signal, byEmail);
    const headers = cleanHeaders(up.headers);
    const readOnly = headers["x-ems-read"];
    delete headers["x-ems-read"];
    // Before the reply goes out, so whoever made the change sees it next.
    if (
      !read &&
      !readOnly &&
      up.statusCode < 400 &&
      !PRIVATE_CHANGE.test(pathname)
    )
      cache.clear();
    res.writeHead(up.statusCode, headers);
    up.on("error", () => res.destroy());
    up.pipe(res);
  } catch (err) {
    if (gone.signal.aborted) return;
    counts.failed += 1;
    const code = err.status ?? 502;
    if (code >= 500)
      console.error(`[lb] ${req.method} ${pathname}:`, err.message);
    reply(
      res,
      code,
      {
        error:
          code === 413
            ? "That upload is too large (5 MB max)."
            : "The server is restarting. Try again in a moment.",
      },
      code === 413 ? { connection: "close" } : { "retry-after": "3" }
    );
  }
});
// Slow or half-open connections can't pile up.
server.headersTimeout = 15_000;
server.requestTimeout = 60_000;
server.keepAliveTimeout = 65_000;
server.maxHeadersCount = 100;

server.on("error", (err) => {
  console.error(
    err.code === "EADDRINUSE"
      ? `[lb] Port ${PORT} is already in use. Is the backend already running?`
      : `[lb] ${err.message}`
  );
  stopping = true;
  for (const w of workers) w.child.kill();
  process.exit(1);
});

server.listen({ port: PORT, host: HOST, backlog: 2048 }, () => {
  console.log(`[lb] http://${HOST}:${PORT} → starting ${WORKERS} processes…`);
  for (let i = 0; i < WORKERS; i++) startWorker(i);
  setInterval(checkHealth, 5000).unref();
});

function stop() {
  if (stopping) return process.exit(1);
  stopping = true;
  console.log("[lb] stopping…");
  server.close();
  server.closeIdleConnections();
  for (const w of workers) if (w.child.connected) w.child.send("stop");
  const wait = setInterval(() => {
    if (workers.every((w) => w.child.exitCode !== null)) process.exit(0);
  }, 100);
  setTimeout(() => {
    clearInterval(wait);
    for (const w of workers) w.child.kill("SIGKILL");
    process.exit(0);
  }, 11_000).unref();
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
