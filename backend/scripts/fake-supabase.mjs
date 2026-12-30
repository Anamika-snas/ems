/**
 * scripts/fake-supabase.mjs
 *
 * A pretend Supabase for load tests: made-up students and events in memory,
 * with a delay like a real database over the internet. Nothing here touches
 * the real project. Every student's password is PASSWORD.
 */

import http from "node:http";
import { hashSync } from "@node-rs/bcrypt";

export const PASSWORD = "load-test-password";
export const studentEmail = (i) =>
  `24r21a${String(i).padStart(4, "0")}@mlrit.ac.in`;

export function startFakeSupabase({
  port = 0,
  delayMs = 40,
  students = 500,
  staff = false,
}) {
  const day = (d) => new Date(Date.now() + d * 86_400_000).toISOString();
  const password_hash = hashSync(PASSWORD, 12);
  const tables = {
    users: Array.from({ length: students }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      email: studentEmail(i),
      full_name: `Student ${i}`,
      role: "user",
      is_active: true,
      password_hash,
    })),
    clubs: Array.from({ length: 20 }, (_, i) => ({
      id: `10000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      name: `Club ${i}`,
      is_active: true,
      created_at: day(-100),
    })),
    events: Array.from({ length: 60 }, (_, i) => ({
      id: `20000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      name: `Event ${i}`,
      description: "An event made up for the load test. ".repeat(10),
      status: "approved",
      hosted: "self",
      club_id: `10000000-0000-4000-8000-${String(i % 20).padStart(12, "0")}`,
      start_datetime: day(i - 10),
      end_datetime: day(i - 9.9),
      publish_at: null,
      created_at: day(-30),
    })),
    departments: [{ id: 1, code: "CSE", name: "Computer Science" }],
    event_participants: Array.from({ length: 10_000 }, (_, i) => ({
      id: i,
      event_id: `20000000-0000-4000-8000-${String(i % 60).padStart(12, "0")}`,
      email: studentEmail(i % 2000),
      pass_type: null,
      registration_status: "approved",
    })),
  };
  // One club and one admin account, for trying pages by hand.
  if (staff)
    tables.users.push(
      {
        ...tables.users[0],
        id: tables.clubs[0].id,
        email: "club@mlrit.ac.in",
        full_name: "Club 0",
        role: "club",
      },
      {
        ...tables.users[0],
        id: "30000000-0000-4000-8000-000000000000",
        email: "admin@mlrit.ac.in",
        full_name: "Admin",
        role: "admin",
      }
    );
  const byEmail = Object.fromEntries(
    ["users", "event_participants"].map((name) => [
      name,
      Map.groupBy(tables[name], (r) => r.email),
    ])
  );
  const stats = { queries: 0, open: 0, mostOpen: 0 };

  const server = http.createServer((req, res) => {
    stats.queries += 1;
    stats.open += 1;
    stats.mostOpen = Math.max(stats.mostOpen, stats.open);
    req.resume();
    const url = new URL(req.url, "http://fake");
    const table = url.pathname.split("/").pop();
    let rows = tables[table] ?? [];
    const filters = [...url.searchParams].flatMap(([col, raw]) => {
      const m = /^(eq|ilike|gt|gte|lt|lte|in)\.(.*)$/.exec(raw);
      return m ? [[col, m[1], m[2].toLowerCase()]] : [];
    });
    const mail = filters.find(
      ([col, op]) => col === "email" && /eq|ilike/.test(op)
    );
    if (mail) rows = byEmail[table]?.get(mail[2]) ?? [];
    for (const [col, op, want] of filters)
      rows = rows.filter((r) => {
        const v = String(r[col]).toLowerCase();
        if (op === "in")
          return want.slice(1, -1).replaceAll('"', "").split(",").includes(v);
        if (op === "gt" || op === "gte") return v >= want;
        if (op === "lt" || op === "lte") return v <= want;
        return v === want;
      });
    // Like the real one: at most 1000 rows a time.
    const from = Number(url.searchParams.get("offset") ?? 0);
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 1000), 1000);
    const total = rows.length;
    rows = rows.slice(from, from + limit);
    const single = (req.headers.accept ?? "").includes("vnd.pgrst.object");
    const body = JSON.stringify(single ? (rows[0] ?? null) : rows);
    setTimeout(() => {
      stats.open -= 1;
      res.writeHead(200, {
        "content-type": "application/json",
        "content-range": `${from}-${from + Math.max(rows.length - 1, 0)}/${total}`,
      });
      res.end(req.method === "HEAD" ? undefined : body);
    }, delayMs);
  });
  return new Promise((ok) =>
    server.listen(port, "127.0.0.1", () =>
      ok({ url: `http://127.0.0.1:${server.address().port}`, stats, server })
    )
  );
}

// Started by the load test as its own process.
if (process.send) {
  const db = await startFakeSupabase(JSON.parse(process.argv[2] ?? "{}"));
  process.send({ url: db.url });
  process.on("message", () => process.send({ stats: db.stats }));
  process.on("disconnect", () => process.exit(0));
}
