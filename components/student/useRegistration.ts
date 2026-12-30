"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import type { RegistrationInfo } from "@/types/api";
import { useSessionState } from "@/lib/session-state";

async function readError(res: Response) {
  try {
    const body = await res.json();
    return typeof body?.error === "string" ? body.error : null;
  } catch {
    return null;
  }
}

async function fetchInfo(eventId: string): Promise<RegistrationInfo | Error> {
  try {
    const res = await fetch(`/api/events/${eventId}/registration`, {
      cache: "no-store",
    });
    if (!res.ok) return new Error((await readError(res)) ?? "Failed to load");
    return ((await res.json()) as { data: RegistrationInfo }).data;
  } catch (e) {
    return e instanceof Error ? e : new Error("Failed to load");
  }
}

/**
 * Passes, seats and the viewer's own registration for one event, plus
 * register / cancel. Same API as the old RegisterPanel.
 */
export function useRegistration(
  eventId: string,
  eventStatus: string | null,
  endsAt: string
) {
  const { data: session, status: sessionStatus } = useSession();
  const [info, setInfo] = useSessionState<RegistrationInfo | null>(
    `registration:${eventId}`,
    null
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useSessionState<string | null>(
    `registration:${eventId}:pass`,
    null
  );
  const [busy, setBusy] = useState(false);
  // `busy` while the action is a cancel (the card words it differently).
  const [cancelling, setCancelling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const signedIn = sessionStatus === "authenticated" && !!session?.user?.email;

  const apply = useCallback(
    (r: RegistrationInfo | Error) => {
      if (r instanceof Error) {
        setLoadError(r.message);
        return;
      }
      setLoadError(null);
      setInfo(r);
      setSelected(
        (cur) =>
          cur ??
          r.registration?.ticket_id ??
          r.passes.find((p) => p.remaining > 0)?.id ??
          r.passes[0]?.id ??
          null
      );
    },
    [setInfo, setSelected]
  );

  const load = useCallback(
    () => fetchInfo(eventId).then(apply),
    [eventId, apply]
  );

  useEffect(() => {
    // Reload once the session settles so `registration` reflects this user.
    if (sessionStatus === "loading" || !eventId) return;
    let cancelled = false;
    fetchInfo(eventId).then((r) => {
      if (!cancelled) apply(r);
    });
    return () => {
      cancelled = true;
    };
  }, [eventId, apply, sessionStatus]);

  const register = async (details?: {
    name: string;
    section: string;
    phone: string;
  }): Promise<boolean> => {
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/events/${eventId}/registration`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(selected ? { ticket_id: selected } : {}),
          ...(details
            ? {
                details: {
                  name: details.name.trim(),
                  ...(details.section.trim()
                    ? { section: details.section.trim() }
                    : {}),
                  phone: details.phone.trim(),
                },
              }
            : {}),
        }),
      });
      if (!res.ok)
        throw new Error((await readError(res)) ?? "Could not register");
      await load();
      return true;
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not register");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!confirm("Cancel your registration for this event?")) return;
    setBusy(true);
    setCancelling(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/events/${eventId}/registration`, {
        method: "DELETE",
      });
      if (!res.ok)
        throw new Error((await readError(res)) ?? "Could not cancel");
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not cancel");
    } finally {
      setBusy(false);
      setCancelling(false);
    }
  };

  const ended = new Date(endsAt).getTime() < now;
  const open = eventStatus === "approved" && !ended;
  const reg = signedIn ? (info?.registration ?? null) : null;
  const passes = info?.passes ?? [];
  const seatsLeft =
    info?.capacity.limit != null
      ? Math.max(info.capacity.limit - info.capacity.taken, 0)
      : null;
  const chosen = passes.find((p) => p.id === selected) ?? null;
  const full = passes.length ? chosen?.remaining === 0 : seatsLeft === 0;
  // Window, seat cap and year/branch rules (server: lib/events/registration-rules).
  const blocked = info?.check && !info.check.ok ? info.check : null;

  return {
    info,
    loadError,
    reload: load,
    signedIn,
    selected,
    setSelected,
    busy,
    cancelling,
    actionError,
    register,
    cancel,
    ended,
    open,
    reg,
    passes,
    seatsLeft,
    chosen,
    full,
    blocked,
  };
}
