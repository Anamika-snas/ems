"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import logger from "@/lib/logger";
import { db } from "@/lib/data/client";
import { useSessionLoading, useSessionState } from "@/lib/session-state";

export type Registration = {
  id: string;
  name: string;
  email: string;
  pass_type: string;
  registration_status: "pending" | "approved" | "rejected";
  registration_date: string;
  ticket_id: string | null;
  /** Ticket price at read time (0 for free / no ticket). */
  amount: number;
  ticketName: string | null;
  // College details given at registration (portal audit migration).
  roll_no?: string | null;
  department?: string | null;
  branch?: string | null;
  year_of_study?: number | null;
  section?: string | null;
  phone?: string | null;
  team_id?: string | null;
};

export type LedgerTicket = {
  id: string;
  name: string;
  price: number;
  available_quantity: number;
  sold_quantity: number;
};

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Registrations + tickets for one event, and the numbers the Overview and
 * Analytics sections show. "Sale" counts confirmed (approved) seats only:
 * paid registrations stay pending until the club confirms payment.
 */
export function useEventLedger(eventId: string | undefined) {
  const [registrations, setRegistrations] = useSessionState<Registration[]>(
    eventId ? `ledger:${eventId}` : null,
    []
  );
  const [tickets, setTickets] = useSessionState<LedgerTicket[]>(
    eventId ? `ledger:${eventId}:tickets` : null,
    []
  );
  const [loading, setLoading] = useSessionLoading(
    eventId ? `ledger:${eventId}:loading` : null,
    true
  );
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!eventId) return;
    setError(null);
    const [regs, tix] = await Promise.all([
      db
        .from("event_participants")
        .select(
          // "*" so the newer detail columns come along when they exist.
          "*"
        )
        .eq("event_id", eventId)
        .order("registration_date", { ascending: false }),
      db
        .from("event_tickets")
        .select("id, name, price, available_quantity, sold_quantity")
        .eq("event_id", eventId)
        .order("price"),
    ]);
    // Signed out: registrations are private, so the list is just empty.
    const signedOut = regs.error?.status === 401 && !tix.error;
    if ((regs.error && !signedOut) || tix.error) {
      logger.error(
        "[ledger] load failed:",
        regs.error?.message ?? tix.error?.message
      );
      setError("Couldn't load registrations. Try again.");
      // Keep the list that loaded earlier.
      setLoading(false);
      return;
    }
    const tList = (tix.data ?? []) as LedgerTicket[];
    const byId = new Map(tList.map((t) => [t.id, t]));
    setTickets(tList);
    setRegistrations(
      (regs.data ?? []).map((r) => {
        const t = r.ticket_id ? byId.get(r.ticket_id) : undefined;
        return {
          ...(r as Omit<Registration, "amount" | "ticketName">),
          amount: Number(t?.price ?? 0),
          ticketName: t?.name ?? null,
        };
      })
    );
    setLoading(false);
  }, [eventId, setLoading, setRegistrations, setTickets]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  /** Optimistic status change; reverts and reports on failure. */
  const setStatus = useCallback(
    async (
      ids: string[],
      patch: Partial<Pick<Registration, "registration_status" | "pass_type">>
    ) => {
      if (!ids.length) return true;
      const before = registrations;
      setRegistrations((rs) =>
        rs.map((r) => (ids.includes(r.id) ? { ...r, ...patch } : r))
      );
      const { error: err } = await db
        .from("event_participants")
        .update(patch)
        .in("id", ids);
      if (err) {
        logger.error("[ledger] update failed:", err.message);
        setRegistrations(before);
        setError("Couldn't update. Your change was undone.");
        return false;
      }
      return true;
    },
    [registrations, setRegistrations]
  );

  const stats = useMemo(() => {
    const today = new Date();
    const seated = registrations.filter((r) => r.pass_type !== "waitlist");
    const confirmed = seated.filter(
      (r) => r.registration_status === "approved"
    );
    const todays = seated.filter((r) =>
      sameDay(new Date(r.registration_date), today)
    );
    const sum = (rs: Registration[]) => rs.reduce((s, r) => s + r.amount, 0);
    return {
      totalRegistrations: seated.length,
      todayRegistrations: todays.length,
      totalSale: sum(confirmed),
      todaySale: sum(
        todays.filter((r) => r.registration_status === "approved")
      ),
      pending: seated.filter((r) => r.registration_status === "pending").length,
      waitlist: registrations.filter((r) => r.pass_type === "waitlist").length,
    };
  }, [registrations]);

  /** Daily registrations + running confirmed revenue, oldest first. */
  const daily = useMemo(() => {
    const map = new Map<
      string,
      { day: string; count: number; amount: number }
    >();
    for (const r of registrations) {
      if (r.pass_type === "waitlist") continue;
      const key = dayKey(new Date(r.registration_date));
      const row = map.get(key) ?? { day: key, count: 0, amount: 0 };
      row.count += 1;
      if (r.registration_status === "approved") row.amount += r.amount;
      map.set(key, row);
    }
    const rows = [...map.values()].sort((a, b) => a.day.localeCompare(b.day));
    const out: ((typeof rows)[number] & { cumulative: number })[] = [];
    for (const r of rows)
      out.push({ ...r, cumulative: (out.at(-1)?.cumulative ?? 0) + r.amount });
    return out;
  }, [registrations]);

  /** Seats by ticket (or Free / Paid when the event has no tickets). */
  const mix = useMemo(() => {
    const seated = registrations.filter(
      (r) => r.pass_type !== "waitlist" && r.registration_status !== "rejected"
    );
    const map = new Map<string, number>();
    for (const r of seated) {
      const k = r.ticketName ?? (r.amount > 0 ? "Paid" : "Free entry");
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return [...map.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [registrations]);

  return {
    registrations,
    tickets,
    loading,
    error,
    clearError: () => setError(null),
    reload: load,
    setStatus,
    stats,
    daily,
    mix,
  };
}

export type EventLedger = ReturnType<typeof useEventLedger>;
