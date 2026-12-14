"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { CheckCircle2, Clock, Hourglass, Ticket } from "lucide-react";
import type {
  MyRegistration,
  RegistrationInfo,
} from "@/app/api/events/[id]/registration/route";

type Props = {
  eventId: string;
  /** events.status — only "approved" events take registrations. */
  eventStatus: string | null;
  /** End (or start) time; registration closes after this. */
  endsAt: string;
  isPaid: boolean;
};

const inr = (n: number) =>
  n === 0
    ? "Free"
    : `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

async function readError(res: Response) {
  try {
    const body = await res.json();
    return typeof body?.error === "string" ? body.error : null;
  } catch {
    return null;
  }
}

async function fetchRegistrationInfo(
  eventId: string
): Promise<RegistrationInfo | Error> {
  try {
    const res = await fetch(`/api/events/${eventId}/registration`, {
      cache: "no-store",
    });
    if (!res.ok) return new Error((await readError(res)) ?? "Failed to load");
    const body = (await res.json()) as { data: RegistrationInfo };
    return body.data;
  } catch (e) {
    return e instanceof Error ? e : new Error("Failed to load");
  }
}

function StatusCard({ reg, isPaid }: { reg: MyRegistration; isPaid: boolean }) {
  if (reg.pass_type === "waitlist") {
    return (
      <div className="flex gap-2.5 rounded-xl bg-white/[0.06] p-3 text-xs">
        <Hourglass
          className="mt-0.5 size-4 shrink-0 text-amber-300"
          aria-hidden
        />
        <p className="leading-relaxed text-white/80">
          <span className="font-semibold text-white">
            You are on the waitlist.
          </span>{" "}
          The club will let you know if a seat opens up.
        </p>
      </div>
    );
  }
  if (reg.registration_status === "pending") {
    return (
      <div className="flex gap-2.5 rounded-xl bg-white/[0.06] p-3 text-xs">
        <Clock className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden />
        <p className="leading-relaxed text-white/80">
          <span className="font-semibold text-white">
            {cap(reg.pass_type)} pass reserved.
          </span>{" "}
          {isPaid
            ? "The club will confirm once your payment is received."
            : "Waiting for the club to confirm."}
        </p>
      </div>
    );
  }
  if (reg.registration_status === "rejected") {
    return (
      <p className="rounded-xl bg-red-500/10 p-3 text-xs text-red-200">
        The club declined this registration.
      </p>
    );
  }
  return (
    <div className="flex gap-2.5 rounded-xl bg-emerald-500/10 p-3 text-xs">
      <CheckCircle2
        className="mt-0.5 size-4 shrink-0 text-emerald-300"
        aria-hidden
      />
      <p className="leading-relaxed text-white/80">
        <span className="font-semibold text-white">You&apos;re in!</span>{" "}
        {cap(reg.pass_type)} pass confirmed.
      </p>
    </div>
  );
}

export function RegisterPanel({ eventId, eventStatus, endsAt, isPaid }: Props) {
  const { data: session, status: sessionStatus } = useSession();
  const [info, setInfo] = useState<RegistrationInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const signedIn = sessionStatus === "authenticated" && !!session?.user?.email;

  const apply = useCallback((result: RegistrationInfo | Error) => {
    if (result instanceof Error) {
      setLoadError(result.message);
      return;
    }
    setLoadError(null);
    setInfo(result);
    setSelected(
      (cur) => cur ?? result.passes.find((p) => p.remaining > 0)?.id ?? null
    );
  }, []);

  const load = useCallback(
    () => fetchRegistrationInfo(eventId).then(apply),
    [eventId, apply]
  );

  useEffect(() => {
    // Reload once the session settles so `registration` reflects this user.
    if (sessionStatus === "loading") return;
    let cancelled = false;
    fetchRegistrationInfo(eventId).then((r) => {
      if (!cancelled) apply(r);
    });
    return () => {
      cancelled = true;
    };
  }, [eventId, apply, sessionStatus]);

  const register = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/events/${eventId}/registration`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(selected ? { ticket_id: selected } : {}),
      });
      if (!res.ok)
        throw new Error((await readError(res)) ?? "Could not register");
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not register");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!confirm("Cancel your registration for this event?")) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/events/${eventId}/registration`, {
        method: "DELETE",
      });
      if (!res.ok)
        throw new Error((await readError(res)) ?? "Could not cancel");
      setSelected(null);
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not cancel");
    } finally {
      setBusy(false);
    }
  };

  const ended = new Date(endsAt).getTime() < now;
  const open = eventStatus === "approved" && !ended;
  const reg = signedIn ? (info?.registration ?? null) : null;
  const passes = info?.passes ?? [];
  const hasPasses = passes.length > 0;
  const seatsLeft =
    info?.capacity.limit != null
      ? Math.max(info.capacity.limit - info.capacity.taken, 0)
      : null;
  const chosen = passes.find((p) => p.id === selected) ?? null;
  const full = hasPasses ? chosen?.remaining === 0 : seatsLeft === 0;

  return (
    <section id="passes" className="dz-panel p-5">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Ticket className="size-3.5" aria-hidden />
        {hasPasses ? "Passes" : "Registration"}
      </h2>

      {loadError && (
        <p className="mt-3 text-xs text-red-300">
          {loadError}{" "}
          <button type="button" onClick={load} className="underline">
            Retry
          </button>
        </p>
      )}

      {!info && !loadError && (
        <p className="mt-3 text-xs text-zinc-400">Loading…</p>
      )}

      {info && hasPasses && (
        <ul
          className="mt-3 flex flex-col gap-2"
          role="radiogroup"
          aria-label="Choose a pass"
        >
          {passes.map((p) => {
            const isMine = reg?.ticket_id === p.id;
            const active = reg ? isMine : selected === p.id;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={!!reg || !open || busy}
                  onClick={() => setSelected(p.id)}
                  className={`w-full rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                    active
                      ? "bg-white/[0.14] ring-1 ring-white/40"
                      : "bg-white/[0.06] hover:bg-white/[0.1]"
                  } disabled:cursor-default`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-white/85">{p.name}</span>
                    <span className="font-semibold">{inr(p.price)}</span>
                  </span>
                  <span className="mt-0.5 block text-[11px] text-zinc-400">
                    {p.remaining > 0
                      ? `${p.remaining} left`
                      : "Sold out · join waitlist"}
                    {p.inclusions.length > 0 && ` · ${p.inclusions.join(", ")}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {info && !hasPasses && (
        <p className="mt-3 text-xs text-zinc-400">
          {isPaid ? "Paid event" : "Free entry"}
          {seatsLeft != null &&
            ` · ${seatsLeft > 0 ? `${seatsLeft} seat${seatsLeft === 1 ? "" : "s"} left` : "Full — join the waitlist"}`}
        </p>
      )}

      {info && reg && (
        <div className="mt-4 flex flex-col gap-3">
          <StatusCard reg={reg} isPaid={isPaid} />
          {!ended && (
            <button
              type="button"
              onClick={cancel}
              disabled={busy}
              className="dz-btn dz-btn--ghost w-full"
            >
              {busy ? "Cancelling…" : "Cancel registration"}
            </button>
          )}
        </div>
      )}

      {info && !reg && (
        <>
          {!open ? (
            <button
              type="button"
              disabled
              className="dz-btn dz-btn--ghost mt-4 w-full"
            >
              {ended ? "Event has ended" : "Registration not open yet"}
            </button>
          ) : !signedIn ? (
            <Link
              href={`/login?callbackUrl=${encodeURIComponent(`/events/${eventId}`)}`}
              className="dz-btn dz-btn--primary mt-4 w-full"
            >
              Sign in to register
            </Link>
          ) : (
            <button
              type="button"
              onClick={register}
              disabled={busy || (hasPasses && !selected)}
              className="dz-btn dz-btn--primary mt-4 w-full"
            >
              {busy
                ? "Registering…"
                : full
                  ? "Join waitlist"
                  : hasPasses && !selected
                    ? "Choose a pass"
                    : "Register"}
            </button>
          )}
        </>
      )}

      {actionError && (
        <p role="alert" className="mt-2 text-xs text-red-300">
          {actionError}
        </p>
      )}
    </section>
  );
}
