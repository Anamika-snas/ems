/**
 * lib/events/submit-check.ts
 *
 * What a club must fill in before an event can go to the admin for review.
 * Returns short, fixable messages (empty list = ready).
 */

export type SubmitEvent = {
  name?: string | null;
  description?: string | null;
  category?: string | null;
  club_id?: string | null;
  organising_department_id?: string | null;
  start_datetime?: string | null;
  end_datetime?: string | null;
  event_mode?: string | null;
  venue?: string | null;
  meeting_link?: string | null;
  registration_opens_at?: string | null;
  registration_closes_at?: string | null;
  participation?: string | null;
  team_min?: number | null;
  team_max?: number | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  registration_fee?: number | string | null;
  max_participants?: number | null;
};

const ms = (iso?: string | null) => (iso ? new Date(iso).getTime() : null);

export function submitProblems(e: SubmitEvent): string[] {
  const out: string[] = [];
  if (!e.name?.trim()) out.push("Add the event name.");
  if (!e.description || e.description.trim().length < 20) {
    out.push("Add a description (at least 20 characters).");
  }
  if (!e.category) out.push("Pick a category.");
  if (!e.club_id) out.push("The event needs an organising club.");
  if (!e.organising_department_id) out.push("Pick the organising department.");

  const start = ms(e.start_datetime);
  const end = ms(e.end_datetime);
  if (start === null) out.push("Set the start date and time.");
  if (end === null) out.push("Set the end date and time.");
  if (start !== null && end !== null && end < start) {
    out.push("The end must be after the start.");
  }

  const online = e.event_mode === "online";
  const hybrid = e.event_mode === "hybrid";
  if (!online && !e.venue?.trim()) out.push("Add the venue.");
  if ((online || hybrid) && !e.meeting_link?.trim()) {
    out.push("Add the online meeting link.");
  } else if (
    e.meeting_link?.trim() &&
    !/^https?:\/\/\S+$/i.test(e.meeting_link.trim())
  ) {
    out.push("Use a full meeting link, like https://meet.google.com/…");
  }
  if (Number(e.registration_fee) < 0) out.push("The fee can't be below 0.");
  if (e.max_participants != null && e.max_participants < 1)
    out.push("The participant limit must be 1 or more, or empty.");

  const opens = ms(e.registration_opens_at);
  const closes = ms(e.registration_closes_at);
  if (opens !== null && closes !== null && closes < opens) {
    out.push("Registration must close after it opens.");
  }
  if (closes !== null && end !== null && closes > end) {
    out.push("Registration must close before the event ends.");
  }

  if (e.participation === "team" || e.participation === "both") {
    if (!e.team_min || !e.team_max)
      out.push("Set the team size (min and max).");
    else if (e.team_max < e.team_min) {
      out.push("Team max size must be at least the min size.");
    }
  }

  if (!e.contact_email?.trim() && !e.contact_phone?.trim()) {
    out.push("Add a contact email or phone.");
  }
  return out;
}
