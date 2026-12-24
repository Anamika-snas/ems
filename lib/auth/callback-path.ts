/**
 * lib/auth/callback-path.ts
 *
 * Where ?callbackUrl= may send someone after signing in: a path on this site,
 * or null. Parsed the way the browser will read it, because "/\evil.com" and
 * "/<tab>/evil.com" look like paths but open another site. Auth pages are
 * refused too, so nobody is sent round in a loop.
 */
const HERE = "http://this-site.invalid";

export function callbackPath(raw: string | null): string | null {
  if (!raw?.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(raw, HERE);
  } catch {
    return null;
  }
  if (url.origin !== HERE || url.pathname.startsWith("//")) return null;
  if (/^\/(register|login|signup|welcome)\b/.test(url.pathname)) return null;
  return url.pathname + url.search + url.hash;
}
