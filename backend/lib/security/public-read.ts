/**
 * lib/security/public-read.ts
 *
 * What the browser may read straight from Supabase through /sb: public
 * tables (row level security still limits the rows) and public files.
 */

const PUBLIC_TABLES = new Set([
  "events",
  "clubs",
  "event_tickets",
  "event_forms",
  "event_categories",
  "departments",
]);

/** May this method + path be forwarded? */
export function isPublicRead(method: string, path: string[]): boolean {
  if (path.some((p) => p === ".." || p === "." || p === "" || /[\\/]/.test(p)))
    return false;
  const read = method === "GET" || method === "HEAD";
  const [service, , a, b] = path;
  if (service === "rest" && path[1] === "v1") {
    return read && path.length === 3 && PUBLIC_TABLES.has(a);
  }
  if (service === "storage" && path[1] === "v1" && a === "object") {
    if (b === "public") return read && path.length > 5;
    // supabase-js lists a folder with POST; it changes nothing.
    if (b === "list") {
      return (
        method === "POST" && path.length === 5 && path[4] === "event-assets"
      );
    }
  }
  return false;
}
