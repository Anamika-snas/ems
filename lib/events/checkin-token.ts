/**
 * lib/events/checkin-token.ts (server only)
 *
 * The text inside a student's check-in QR code:
 *   EMS1.<registration id>.<signature>
 * The signature is an HMAC of event + registration with a server secret,
 * so a code can't be guessed or moved to another event. It never expires:
 * a registration that is cancelled or rejected is refused at scan time.
 */

import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const PREFIX = "EMS1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function secret() {
  const s = process.env.CHECKIN_SECRET || process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("CHECKIN_SECRET or NEXTAUTH_SECRET must be set");
  return s;
}

function sign(eventId: string, registrationId: string) {
  return createHmac("sha256", secret())
    .update(`checkin:${eventId.toLowerCase()}:${registrationId.toLowerCase()}`)
    .digest("base64url")
    .slice(0, 22);
}

export function checkinToken(eventId: string, registrationId: string) {
  return `${PREFIX}.${registrationId.toLowerCase()}.${sign(eventId, registrationId)}`;
}

/** The registration id in a valid code for this event, else null. */
export function readCheckinToken(
  eventId: string,
  token: string
): string | null {
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX || !UUID.test(parts[1]))
    return null;
  const want = Buffer.from(sign(eventId, parts[1]));
  const got = Buffer.from(parts[2]);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  return parts[1].toLowerCase();
}
