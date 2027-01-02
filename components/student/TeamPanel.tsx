"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Crown, LogOut, UserMinus, Users } from "lucide-react";
import type { TeamsInfo, Team } from "@/types/api";
import type { StudentProfile } from "@/types/api";
import {
  StudentDetailsForm,
  detailsFrom,
  detailsProblem,
} from "./StudentDetailsForm";
import { InviteForm, ReceivedInvites } from "./TeamInvites";
import { useHashTarget } from "./useHashTarget";
import { useSessionState } from "@/lib/session-state";

async function send(eventId: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/events/${eventId}/teams`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      json?.issues?.[0]?.message ?? json?.error ?? "Something went wrong."
    );
  }
  return json?.data;
}

/**
 * Team registration on the event page: start a team (you lead it and get an
 * invite code) or join one with a code. Every teammate signs in and joins
 * from their own student account, so each one is checked.
 */
export function TeamPanel({
  eventId,
  ticketId,
  canJoin,
  blockedReason,
  onChanged,
  myEmail,
  profile,
}: {
  eventId: string;
  /** Chosen pass, when the event sells passes. */
  ticketId: string | null;
  /** Signed in as a student and registration is open for them. */
  canJoin: boolean;
  blockedReason: string | null;
  onChanged: () => void;
  myEmail: string | null;
  /** The student's college details, to confirm with create / join. */
  profile: StudentProfile | null;
}) {
  const [info, setInfo] = useSessionState<TeamsInfo | null>(
    `teams:${eventId}`,
    null
  );
  const [mode, setMode] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [details, setDetails] = useState(() => detailsFrom(profile));

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/events/${eventId}/teams`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) setInfo(json.data as TeamsInfo);
    } catch {
      // keep the last view; actions report their own errors
    }
  }, [eventId, setInfo]);

  useEffect(() => {
    void load();
  }, [load]);

  useHashTarget("team", !!info);

  const act = async (body: Record<string, unknown>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError(null);
    try {
      await send(eventId, body);
      setName("");
      setCode("");
      await load();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  /** The student's details as the server expects them. */
  const confirmed = () => ({
    name: details.name.trim(),
    phone: details.phone.trim(),
    ...(details.section.trim() ? { section: details.section.trim() } : {}),
  });

  if (!info) return <div className="og-skel mt-6 h-40" />;
  const sizeText =
    info.team_min && info.team_max
      ? info.team_min === info.team_max
        ? `${info.team_min} members`
        : `${info.team_min}–${info.team_max} members`
      : "a team";

  return (
    <section
      id="team"
      className="st-dash mt-6 scroll-mt-24 p-5 max-md:mt-4"
      aria-labelledby="team-h"
    >
      <h3 id="team-h" className="flex items-center gap-2 text-sm font-semibold">
        <Users className="size-4" aria-hidden /> Team registration · {sizeText}
      </h3>

      {info.mine ? (
        <MyTeam
          eventId={eventId}
          team={info.mine}
          teamMin={info.team_min}
          teamMax={info.team_max}
          myEmail={myEmail}
          busy={busy}
          copied={copied}
          onCopy={async () => {
            try {
              await navigator.clipboard.writeText(info.mine!.invite_code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            } catch {
              // clipboard blocked: the code is on screen
            }
          }}
          onLeave={() =>
            act(
              { action: "leave" },
              "Leave this team? Your registration for the event is cancelled."
            )
          }
          onRemove={(m) =>
            act(
              { action: "remove", email: m },
              "Remove this member? Their registration is cancelled."
            )
          }
        />
      ) : !canJoin ? (
        <p className="mt-3 text-sm text-[var(--og-muted)]">
          {blockedReason ?? "Sign in with your student account to register."}
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm text-[var(--og-muted)]">
            One teammate starts the team and shares the invite code. Everyone
            else joins with the code, or accepts an invitation, from their own
            account.
          </p>
          <ReceivedInvites
            eventId={eventId}
            getAcceptBody={() => {
              const problem = detailsProblem(details);
              return problem
                ? { problem: `${problem} (under “Your details” below)` }
                : {
                    body: {
                      details: confirmed(),
                      ticket_id: ticketId ?? undefined,
                    },
                  };
            }}
            onAccepted={() => {
              void load();
              onChanged();
            }}
          />
          <div className="og-switch mt-4" role="group" aria-label="Team option">
            <button
              type="button"
              aria-pressed={mode === "create"}
              onClick={() => setMode("create")}
            >
              Start a team
            </button>
            <button
              type="button"
              aria-pressed={mode === "join"}
              onClick={() => setMode("join")}
            >
              Join with a code
            </button>
          </div>
          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const problem = detailsProblem(details);
              if (problem) {
                setError(problem);
                return;
              }
              const d = confirmed();
              void act(
                mode === "create"
                  ? {
                      action: "create",
                      name,
                      details: d,
                      ticket_id: ticketId ?? undefined,
                    }
                  : {
                      action: "join",
                      code,
                      details: d,
                      ticket_id: ticketId ?? undefined,
                    }
              );
            }}
          >
            <label className="min-w-[200px] flex-1">
              <span className="og-label">
                {mode === "create" ? "Team name" : "Invite code"}
              </span>
              {mode === "create" ? (
                <input
                  className="og-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                  required
                  placeholder="Byte Busters"
                />
              ) : (
                <input
                  className="og-input uppercase tracking-[0.3em]"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  maxLength={6}
                  required
                  placeholder="A1B2C3"
                />
              )}
            </label>
            {profile && (
              <div className="w-full rounded-lg border border-[var(--og-line)] p-4">
                <p className="og-label mb-3">
                  Your details{mode === "create" ? " (team leader)" : ""}
                </p>
                <StudentDetailsForm
                  profile={profile}
                  value={details}
                  onChange={setDetails}
                />
              </div>
            )}
            <button type="submit" className="og-btn" disabled={busy}>
              {busy
                ? "Please wait…"
                : mode === "create"
                  ? "Create team"
                  : "Join team"}
            </button>
          </form>
        </>
      )}

      {error && (
        <p role="alert" className="og-note og-note--err mt-3">
          {error}
        </p>
      )}
    </section>
  );
}

function MyTeam({
  eventId,
  team,
  teamMin,
  teamMax,
  myEmail,
  busy,
  copied,
  onCopy,
  onLeave,
  onRemove,
}: {
  eventId: string;
  team: Team;
  teamMin: number | null;
  teamMax: number | null;
  myEmail: string | null;
  busy: boolean;
  copied: boolean;
  onCopy: () => void;
  onLeave: () => void;
  onRemove: (email: string) => void;
}) {
  const me = myEmail?.toLowerCase() ?? "";
  const iLead = team.leader_email.toLowerCase() === me;
  const count = team.members.length;
  const need = Math.max((teamMin ?? 1) - count, 0);
  const full = teamMax != null && count >= teamMax;

  return (
    <div className="mt-3 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-lg font-semibold">{team.name}</p>
        <span
          className={`og-pill ${team.complete ? "og-pill--ok" : "og-pill--warn"}`}
        >
          {team.complete ? (full ? "Team full" : "Ready") : `Need ${need} more`}
        </span>
      </div>

      {!full && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-[var(--og-muted)]">Invite code</span>
          <code className="rounded-md border border-[var(--og-line-strong)] px-2 py-1 font-mono text-base tracking-[0.3em]">
            {team.invite_code}
          </code>
          <button
            type="button"
            className="og-ghost h-8 text-xs"
            onClick={onCopy}
          >
            {copied ? (
              <Check className="size-3.5" aria-hidden />
            ) : (
              <Copy className="size-3.5" aria-hidden />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}

      {iLead && !full && <InviteForm eventId={eventId} />}

      <ul className="divide-y divide-[var(--og-line)] text-sm">
        {team.members.map((m) => (
          <li key={m.email} className="flex items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 font-medium">
                {m.name || m.email.split("@")[0]}
                {m.role === "leader" && (
                  <Crown
                    className="size-3.5 text-[var(--og-warn-text,#b45309)]"
                    aria-label="Team leader"
                  />
                )}
              </span>
              <span className="block text-xs text-[var(--og-muted)]">
                {[
                  m.roll_no?.toUpperCase(),
                  m.branch,
                  m.year_of_study ? `Year ${m.year_of_study}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || m.email}
              </span>
            </span>
            {iLead && m.role !== "leader" && (
              <button
                type="button"
                className="og-ghost h-8 text-xs"
                disabled={busy}
                onClick={() => onRemove(m.email)}
                aria-label={`Remove ${m.name || m.email}`}
              >
                <UserMinus className="size-3.5" aria-hidden /> Remove
              </button>
            )}
          </li>
        ))}
      </ul>

      <button
        type="button"
        className="og-ghost h-8 text-xs"
        disabled={busy || (iLead && count > 1)}
        title={
          iLead && count > 1
            ? "Remove your teammates first, then you can leave"
            : undefined
        }
        onClick={onLeave}
      >
        <LogOut className="size-3.5" aria-hidden />
        {iLead && count === 1 ? "Delete team and leave" : "Leave team"}
      </button>
    </div>
  );
}
