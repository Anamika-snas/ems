/**
 * lib/student/suggest.ts
 *
 * Which upcoming events to suggest to a student. Points, highest first:
 *   3  the category is one of their interests
 *   2  the event targets their department
 *   2  it is run by a club they follow or joined
 * Ties go to the event that starts sooner. Events they can't or needn't
 * register for (closed, not eligible, already registered) are left out, so
 * with no interests set they still see what they can join next.
 */

export type SuggestEvent = {
  id: string;
  category: string | null;
  club_id: string | null;
  start_datetime: string | null;
  target_department_ids: string[];
  can_register: boolean;
  registered: boolean;
};

export type SuggestFor = {
  interests: string[];
  departmentId: string | null;
  clubIds: string[];
};

export function suggestScore(e: SuggestEvent, me: SuggestFor) {
  return (
    (e.category && me.interests.includes(e.category) ? 3 : 0) +
    (me.departmentId && e.target_department_ids.includes(me.departmentId)
      ? 2
      : 0) +
    (e.club_id && me.clubIds.includes(e.club_id) ? 2 : 0)
  );
}

export function suggestEvents<T extends SuggestEvent>(
  events: T[],
  me: SuggestFor,
  limit = 4
): T[] {
  const t = (e: T) => (e.start_datetime ? Date.parse(e.start_datetime) : 0);
  return events
    .filter((e) => e.can_register && !e.registered)
    .map((e) => ({ e, score: suggestScore(e, me) }))
    .sort((a, b) => b.score - a.score || t(a.e) - t(b.e))
    .slice(0, limit)
    .map((x) => x.e);
}
