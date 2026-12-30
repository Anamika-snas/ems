/**
 * scripts/load-test.mjs   (npm run build, then npm run loadtest)
 *
 * 500 students use the site at the same time for about a minute: all sign
 * in at once, then keep opening pages. It starts its own copy of the load
 * balancer against a pretend database (fake-supabase.mjs), so the real
 * Supabase project is never touched. Halfway, one backend process is killed
 * to check that nobody notices.
 *
 *   USERS=500 SECONDS=30 npm run loadtest
 */

import { fork, spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PASSWORD, studentEmail } from "./fake-supabase.mjs";

const USERS = Number(process.env.USERS || 500);
const SECONDS = Number(process.env.SECONDS || 30);
const PORT = Number(process.env.PORT || 4100);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

const db = fork(path.join(root, "scripts/fake-supabase.mjs"), [
  JSON.stringify({ students: USERS }),
]);
const fromDb = () => new Promise((ok) => db.once("message", ok));
const { url: dbUrl } = await fromDb();
const lb = spawn(process.execPath, ["server/load-balancer.mjs"], {
  cwd: root,
  stdio: ["ignore", "ignore", "inherit"],
  env: {
    ...process.env,
    NEXTAUTH_SECRET: "load-test-only-secret-0123456789abcdef",
    NEXTAUTH_URL: `http://127.0.0.1:${PORT}`,
    // These win over backend/.env, so the real project is never used.
    SUPABASE_URL: dbUrl,
    SUPABASE_ANON_KEY: "load-test-anon",
    SUPABASE_SERVICE_ROLE_KEY: "load-test-service",
    BACKEND_PORT: String(PORT),
    LOG_LEVEL: "error",
  },
});
process.on("exit", () => {
  lb.kill();
  db.kill();
});

const agent = new http.Agent({ keepAlive: true, maxSockets: Infinity });
const took = new Map();
const problems = new Map();

function call(label, method, url, { cookie = "", body, type } = {}) {
  const t0 = performance.now();
  return new Promise((ok) => {
    const finish = (status, headers = {}, text = "") => {
      if (label) {
        if (!took.has(label)) took.set(label, []);
        took.get(label).push(performance.now() - t0);
        if (status >= 400 || !status) {
          const k = `${label}: ${status || text}`;
          problems.set(k, (problems.get(k) ?? 0) + 1);
        }
      }
      ok({ status, headers, text });
    };
    const req = http.request(
      {
        agent,
        host: "127.0.0.1",
        port: PORT,
        path: url,
        method,
        headers: {
          ...(cookie && { cookie }),
          ...(body && {
            "content-type": type,
            "content-length": Buffer.byteLength(body),
          }),
        },
      },
      (res) => {
        const parts = [];
        res.on("data", (c) => parts.push(c));
        res.on("end", () =>
          finish(res.statusCode, res.headers, Buffer.concat(parts).toString())
        );
        res.on("error", (e) => finish(0, {}, e.code));
      }
    );
    req.on("error", (e) => finish(0, {}, e.code));
    req.end(body);
  });
}
const status = async () =>
  JSON.parse((await call(null, "GET", "/lb-status")).text || "{}");

for (let i = 0; ; i++) {
  const s = await status().catch(() => ({}));
  if (s.processes?.length && s.processes.every((p) => p.up)) break;
  if (i > 120) throw new Error("backend did not start");
  await sleep(250);
}

const jar = (r) =>
  (r.headers["set-cookie"] ?? []).map((c) => c.split(";", 1)[0]).join("; ");

async function signIn(i) {
  const csrf = await call("sign-in page", "GET", "/api/auth/csrf");
  if (csrf.status !== 200) return null;
  const r = await call(
    "sign in (password check)",
    "POST",
    "/api/auth/callback/credentials",
    {
      cookie: jar(csrf),
      type: "application/x-www-form-urlencoded",
      body: new URLSearchParams({
        csrfToken: JSON.parse(csrf.text).csrfToken,
        email: studentEmail(i),
        password: PASSWORD,
        json: "true",
      }).toString(),
    }
  );
  const cookie = jar(r);
  return cookie.includes("session-token") ? cookie : null;
}

const PAGES = [
  ["who am I", "/api/me"],
  ["events list", "/sb/rest/v1/events?select=*&status=eq.approved"],
  ["explore", "/api/events/explore"],
  ["my dashboard", "/api/me/dashboard"],
  ["clubs", "/api/clubs/summary"],
  ["my notifications", "/api/me/notifications"],
];

console.log(`${USERS} students signing in at the same moment…`);
const t0 = performance.now();
const cookies = await Promise.all(
  Array.from({ length: USERS }, (_, i) => signIn(i))
);
const signedIn = cookies.filter(Boolean).length;
console.log(
  `  ${signedIn}/${USERS} signed in after ${((performance.now() - t0) / 1000).toFixed(1)} s`
);

console.log(`${USERS} students opening pages for ${SECONDS} s…`);
const until = performance.now() + SECONDS * 1000;
let pages = 0;
let wrongPerson = 0;
async function student(i) {
  await sleep(Math.random() * 2000);
  while (performance.now() < until) {
    const [label, url] = PAGES[Math.floor(Math.random() * PAGES.length)];
    const r = await call(label, "GET", url, { cookie: cookies[i] ?? "" });
    pages += 1;
    if (
      url === "/api/me" &&
      r.status === 200 &&
      !r.text.includes(studentEmail(i))
    )
      wrongPerson += 1;
    await sleep(500 + Math.random() * 1500);
  }
}
let killed = null;
setTimeout(async () => {
  killed = (await status()).processes[0].pid;
  console.log(`  killing backend process ${killed} on purpose`);
  process.kill(killed);
}, SECONDS * 500);
await Promise.all(Array.from({ length: USERS }, (_, i) => student(i)));

const s = await status();
db.send("stats");
const { stats: dbStats } = await fromDb();
const at = (list, q) =>
  Math.round(list[Math.min(list.length - 1, Math.floor(list.length * q))]);
console.table(
  Object.fromEntries(
    [...took].map(([k, v]) => {
      v.sort((a, b) => a - b);
      return [
        k,
        {
          count: v.length,
          "typical ms": at(v, 0.5),
          "95% under ms": at(v, 0.95),
          "slowest ms": at(v, 1),
        },
      ];
    })
  )
);
console.log("requests per second:", Math.round(pages / SECONDS));
console.log(
  "database queries:",
  dbStats.queries,
  "most at once:",
  dbStats.mostOpen
);
console.log("cache:", s.cache);
console.log("processes:", s.processes);
console.log(
  "failed requests:",
  problems.size ? Object.fromEntries(problems) : 0
);
console.log("answers meant for someone else:", wrongPerson);
const replaced = s.processes.every((p) => p.up && p.pid !== killed);
console.log("killed process replaced:", replaced);
const good = !problems.size && !wrongPerson && replaced && signedIn === USERS;
console.log(good ? "PASS" : "FAIL");
process.exit(good ? 0 : 1);
