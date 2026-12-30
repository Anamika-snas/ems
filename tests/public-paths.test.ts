/**
 * A file in public/ wins over a page at the same address: public/clubs/scope
 * once made /clubs/scope download a logo instead of opening the club.
 */

import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { clubHref, clubLogo } from "@/lib/events/discover-event";

const pub = path.resolve(__dirname, "../public");

it("club logos exist and never sit at a club page's address", () => {
  for (const name of ["SCOPE", "CIE MLRIT", "NSS", "APEX Club"]) {
    const logo = clubLogo(name);
    expect(fs.existsSync(path.join(pub, logo)), logo).toBe(true);
    expect(fs.existsSync(path.join(pub, clubHref(name)))).toBe(false);
  }
  expect(fs.existsSync(path.join(pub, "clubs"))).toBe(false);
});
