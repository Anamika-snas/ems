/**
 * scripts/dev.mjs   (npm run dev)
 *
 * Starts the backend (port 4000) together with the site, so sign-in never
 * fails because only half of EMS is running. Arguments go to the site.
 */

import { spawn } from "node:child_process";
import net from "node:net";

const backendRunning = await new Promise((resolve) => {
  const socket = net.connect(4000, "127.0.0.1");
  socket.on("connect", () => {
    socket.destroy();
    resolve(true);
  });
  socket.on("error", () => resolve(false));
});

// BACKEND_URL means another backend is used.
if (!backendRunning && !process.env.BACKEND_URL) {
  spawn("npm run dev", {
    cwd: "backend",
    shell: true,
    stdio: ["ignore", "inherit", "inherit"],
  }).on("exit", () =>
    console.error("\nThe backend stopped. Sign-in and data won't work.\n")
  );
}

spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", ...process.argv.slice(2)],
  { stdio: "inherit" }
).on("exit", (code) => process.exit(code ?? 1));
