/** False for days that don't exist, like 2027-02-30 (Date rolls them over). */
export function isRealDate(text: string): boolean {
  if (Number.isNaN(Date.parse(text))) return false;
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!day) return true;
  const [, y, m, d] = day.map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDate() === d;
}
