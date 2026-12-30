/**
 * The frontend and backend are separate apps, so rules both need (event
 * stages, form checks, types) exist in each. They must stay identical:
 * after changing one, copy it over the other.
 */

import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const text = (f: string) =>
  fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");
function walk(dir: string): string[] {
  return fs
    .readdirSync(path.join(root, dir), { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]
    );
}

it("files in both apps are the same", () => {
  const shared = [...walk("lib"), ...walk("types")].filter((f) =>
    fs.existsSync(path.join(root, "backend", f))
  );
  expect(shared.length).toBeGreaterThan(10);
  expect(shared.filter((f) => text(f) !== text(`backend/${f}`))).toEqual([]);
});
