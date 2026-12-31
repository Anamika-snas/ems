/**
 * The frontend must hold no secrets and no way around the backend: no
 * server keys, no direct database access, no API routes of its own.
 */

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
function files(dir: string): string[] {
  const at = path.join(root, dir);
  if (!fs.existsSync(at)) return [];
  return fs
    .readdirSync(at, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory()
        ? files(path.join(dir, e.name))
        : /\.(tsx?|jsx?|mjs|json)$/.test(e.name)
          ? [path.join(dir, e.name)]
          : []
    );
}
const sources = [
  ...["app", "components", "lib", "types", "public"].flatMap(files),
  "next.config.ts",
];

describe("frontend holds no secrets", () => {
  it("never names a secret or a Supabase key", () => {
    const bad =
      /SERVICE_ROLE|NEXTAUTH_SECRET|CHECKIN_SECRET|SUPABASE_[A-Z_]*KEY|SUPABASE_URL|GEMINI_API_KEY|sb_(secret|publishable)_|eyJhbGciOi/;
    const hits = sources.filter((f) =>
      bad.test(fs.readFileSync(path.join(root, f), "utf8"))
    );
    expect(hits).toEqual([]);
  });

  it("has no API routes, server actions or env file of its own", () => {
    for (const p of [
      "app/api",
      "app/sb",
      "app/actions",
      "lib/supabase/admin.ts",
    ])
      expect(fs.existsSync(path.join(root, p)), p).toBe(false);
    const actions = sources.filter((f) =>
      /^\s*["']use server["']/m.test(
        fs.readFileSync(path.join(root, f), "utf8")
      )
    );
    expect(actions).toEqual([]);
    // Only file names here: a failing test must never print the secrets.
    const leaky = fs
      .readdirSync(root)
      .filter((f) => f.startsWith(".env") && f !== ".env.example")
      .filter((f) =>
        /SECRET|SERVICE_ROLE|ANON_KEY|API_KEY/.test(
          fs.readFileSync(path.join(root, f), "utf8")
        )
      );
    expect(leaky).toEqual([]);
  });
});
