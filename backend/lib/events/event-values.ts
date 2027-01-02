/**
 * lib/events/event-values.ts
 *
 * Limits for event fields saved through the data gateway. Drafts may be
 * incomplete, so empty values pass; what is filled in must make sense.
 */

import { isRealDate } from "@/lib/utils/real-date";

type Row = Record<string, unknown>;

const MAX_NAME = 200;
const MAX_TEXT = 20_000;
const DATES = [
  "start_datetime",
  "end_datetime",
  "registration_opens_at",
  "registration_closes_at",
];
const empty = (v: unknown) => v === null || v === undefined || v === "";

/** The first thing wrong with these values, or null. */
export function eventValuesProblem(row: Row): string | null {
  if ("name" in row) {
    if (typeof row.name !== "string") return "The event name must be text";
    if (row.name.length > MAX_NAME)
      return `Keep the event name under ${MAX_NAME} characters`;
  }
  for (const v of Object.values(row))
    if (typeof v === "string" && v.length > MAX_TEXT)
      return `Keep each text under ${MAX_TEXT} characters`;
  for (const key of DATES)
    if (!empty(row[key]) && !isRealDate(String(row[key])))
      return "Pick a date that exists";
  if (!empty(row.registration_fee) && !(Number(row.registration_fee) >= 0))
    return "The entry fee can't be below 0";
  if (!empty(row.max_participants)) {
    const n = Number(row.max_participants);
    if (!Number.isInteger(n) || n < 1)
      return "The participant limit must be 1 or more, or empty";
  }
  if (!empty(row.meeting_link) && !isWebLink(String(row.meeting_link)))
    return "Use a full meeting link, like https://meet.google.com/…";
  if (
    !empty(row.contact_email) &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(row.contact_email).trim())
  )
    return "Enter a valid contact email";
  return eventPairProblem(row, row);
}

/** Values that must fit together; only looked at when one is in `changed`. */
export function eventPairProblem(row: Row, changed: Row): string | null {
  const touched = (...keys: string[]) =>
    keys.some((k) => k in changed) && keys.every((k) => !empty(row[k]));
  if (
    touched("start_datetime", "end_datetime") &&
    Date.parse(String(row.end_datetime)) <
      Date.parse(String(row.start_datetime))
  )
    return "The end must be after the start";
  if (
    touched("team_min", "team_max") &&
    Number(row.team_max) < Number(row.team_min)
  )
    return "Team max size must be at least the min size";
  return null;
}

const isWebLink = (text: string) => /^https?:\/\/\S+$/i.test(text.trim());
