/**
 * server/worker.mjs
 *
 * One backend process. The load balancer starts several of these, each on
 * its own private port, and stops them when it stops.
 */

import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import next from "next";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const hostname = "127.0.0.1";

// Port 0 = any free port; the real one is reported to the load balancer.
const server = http.createServer();
await new Promise((ok) => server.listen(0, hostname, ok));
const { port } = server.address();

const app = next({ dev: false, dir, hostname, port });
const handle = app.getRequestHandler();
await app.prepare();
server.on("request", (req, res) => {
  handle(req, res).catch((err) => {
    console.error("[worker] request failed:", err);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});
// Longer than the load balancer keeps idle connections, so it never reuses
// one this side is closing.
server.keepAliveTimeout = 75_000;
server.headersTimeout = 80_000;

process.send?.({ ready: true, port });

// The load balancer is gone (crash included): don't stay behind.
process.on("disconnect", () => process.exit(0));
process.on("message", (m) => {
  if (m !== "stop") return;
  server.close(() => process.exit(0));
  server.closeIdleConnections();
  setTimeout(() => process.exit(0), 10_000).unref();
});
// Ctrl+C reaches every process; let the load balancer finish requests first.
process.on("SIGINT", () => {});
