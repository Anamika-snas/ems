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

/**
 * Event columns that are not for the public. The browser may still ask for
 * "*", so they are taken out of every reply, and a query that names one (to
 * select, filter or sort by it) is refused: a filter alone would let a
 * caller guess the value letter by letter.
 */
export const PRIVATE_COLUMNS = [
  "meeting_link",
  "estimated_budget",
  "event_blueprint",
  "review_feedback",
  "reviewed_by",
  "approved_details",
];

export function namesPrivateColumn(search: URLSearchParams): boolean {
  for (const [key, value] of search) {
    const text = `${key}=${value}`.toLowerCase();
    // No page needs a backslash; it could be used to hide a name.
    if (text.includes("\\")) return true;
    if (PRIVATE_COLUMNS.some((c) => text.includes(c))) return true;
  }
  return false;
}

/** The reply without private columns, at any depth (embedded events too). */
export function withoutPrivate(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutPrivate);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([k]) => !PRIVATE_COLUMNS.includes(k))
      .map(([k, v]) => [k, withoutPrivate(v)])
  );
}
