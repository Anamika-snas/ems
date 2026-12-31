/**
 * lib/supabase/read-all.ts  (server only)
 *
 * Supabase returns at most 1000 rows per reply, whatever .limit() says, and
 * gives no warning. These read page after page until everything is in.
 *
 * The query must have a stable order that ends in a unique column (usually
 * .order("id")), or rows could repeat or go missing between pages.
 */

export const PAGE_ROWS = 1000;
/** Ids per request, so the address stays short enough. */
const ID_CHUNK = 150;

type DbError = { message: string; code?: string };
type Page<T> = PromiseLike<{ data: T[] | null; error: DbError | null }>;
export type AllRows<T> =
  { data: T[]; error: null } | { data: null; error: DbError };

/** Every row of a query: readAll((from, to) => query.range(from, to)). */
export async function readAll<T>(
  page: (from: number, to: number) => Page<T>
): Promise<AllRows<T>> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_ROWS) {
    const { data, error } = await page(from, from + PAGE_ROWS - 1);
    if (error) return { data: null, error };
    for (const row of data ?? []) rows.push(row);
    if (!data || data.length < PAGE_ROWS) return { data: rows, error: null };
  }
}

/** The same for a query filtered by a list of ids, however long. */
export async function readAllIn<T>(
  ids: string[],
  page: (ids: string[], from: number, to: number) => Page<T>
): Promise<AllRows<T>> {
  const rows: T[] = [];
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const part = ids.slice(i, i + ID_CHUNK);
    const res = await readAll<T>((from, to) => page(part, from, to));
    if (res.error) return res;
    for (const row of res.data) rows.push(row);
  }
  return { data: rows, error: null };
}
