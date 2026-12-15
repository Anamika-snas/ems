/** Stored time ↔ <input type="datetime-local"> in college time (IST). */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  return new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(0, 16);
}

export const fromLocalInput = (v: string) =>
  v ? new Date(`${v}:00+05:30`).toISOString() : null;
