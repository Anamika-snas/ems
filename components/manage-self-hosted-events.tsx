"use client";
import logger from "@/lib/logger";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Eye } from "lucide-react";
import { StageBadge } from "@/components/events/StageBadge";
import {
  ReviewDialog,
  type ReviewEvent,
} from "@/components/admin/ReviewDialog";
import { day } from "@/components/admin/kit";
import { db } from "@/lib/data/client";
import { useSessionLoading, useSessionState } from "@/lib/session-state";
import { stackLabels } from "@/lib/stack-labels";
type DBEvent = ReviewEvent & {
  start_datetime: string;
  additional_details?: string | null;
  clubs?: {
    name: string | null;
    avatar_url: string | null;
    email: string | null;
  } | null;
};

// Admin approvals queue filters. "pending_approval" is the default view.
const FILTERS = [
  {
    value: "queue",
    label: "To review",
    statuses: ["pending_approval", "under_review"],
  },
  { value: "approved", label: "Approved", statuses: ["approved"] },
  { value: "rejected", label: "Sent back", statuses: ["rejected"] },
  { value: "cancelled", label: "Cancelled", statuses: ["cancelled"] },
  {
    value: "all",
    label: "All submitted",
    statuses: [
      "pending_approval",
      "under_review",
      "approved",
      "rejected",
      "cancelled",
    ],
  },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

export function ManageSelfHostedEvents() {
  const [filter, setFilter] = useSessionState<Filter>(
    "review-queue:filter",
    "queue"
  );
  const [events, setEvents] = useSessionState<DBEvent[]>(
    `review-queue:${filter}`,
    []
  );
  const [loading, setLoading] = useSessionLoading(
    `review-queue:${filter}:loading`,
    true
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [selectedEvent, setSelectedEvent] = useState<DBEvent | null>(null);

  useEffect(() => {
    let ignore = false;
    const loadEvents = async () => {
      // Every club-submitted event in the chosen state (global view).
      let query = db
        .from("events")
        .select("*, clubs(name, avatar_url, email)")
        .eq("hosted", "self")
        .order("created_at", { ascending: false });
      // Drafts are private to the club until submitted.
      const statuses = FILTERS.find((f) => f.value === filter)!.statuses;
      query = query.in("status", [...statuses]);
      const { data, error } = await query;
      if (ignore) return;
      setLoading(false);
      if (error) {
        logger.error("Failed to load events:", error.message);
        setLoadFailed(true);
      } else {
        setLoadFailed(false);
        // Supabase typing sometimes infers related tables as arrays; cast safely
        setEvents(data as unknown as DBEvent[]);
      }
    };

    void loadEvents();
    const onFocus = () => {
      void loadEvents();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      ignore = true;
      window.removeEventListener("focus", onFocus);
    };
  }, [filter, reload, setEvents, setLoading]);

  // Review actions go through /api/admin/events/[id]/review (admin only).
  const reviewed = (id: string) => {
    setSelectedEvent(null);
    setActionError(null);
    setLoading(true);
    setReload((n) => n + 1);
    void id;
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <Button
            key={f.value}
            size="sm"
            variant={filter === f.value ? "default" : "outline"}
            aria-pressed={filter === f.value}
            onClick={() => {
              setLoading(true);
              setFilter(f.value);
            }}
          >
            {f.label}
          </Button>
        ))}
      </div>
      {actionError && (
        <p role="alert" className="mb-4 text-sm text-[var(--dz-err)]">
          {actionError}
        </p>
      )}

      <Card className="bg-[var(--dz-surface-1)] border-[var(--dz-border)] text-[var(--dz-text)]">
        <div className="relative overflow-x-auto">
          <table
            className="w-full tbl-stack"
            style={stackLabels([
              "Club",
              "Event Details",
              "Date & Attendees",
              "Budget",
              "Status",
              "Actions",
            ])}
          >
            <thead>
              <tr className="border-b border-[var(--dz-border)]">
                <th className="text-left p-4 text-[var(--dz-text)] font-medium">
                  Club
                </th>
                <th className="text-left p-4 text-[var(--dz-text)] font-medium">
                  Event Details
                </th>
                <th className="text-left p-4 text-[var(--dz-text)] font-medium">
                  Date & Attendees
                </th>
                <th className="text-left p-4 text-[var(--dz-text)] font-medium">
                  Budget
                </th>
                <th className="text-left p-4 text-[var(--dz-text)] font-medium">
                  Status
                </th>
                <th className="text-left p-4 text-[var(--dz-text)] font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {!loading && events.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="p-8 text-center text-sm text-[var(--dz-muted)]"
                  >
                    {loadFailed
                      ? "These events didn't load. Reload the page to try again."
                      : "No events here."}
                  </td>
                </tr>
              )}
              {events.map((event) => (
                <tr
                  key={event.id}
                  className="border-b border-[var(--dz-border)] hover:bg-[var(--dz-surface-2)]"
                >
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarImage
                          src={event.clubs?.avatar_url || undefined}
                          alt={event.clubs?.name || "Club"}
                        />
                        <AvatarFallback className="bg-neutral-600 text-white">
                          {(event.clubs?.name || "Club")
                            .split(" ")
                            .map((n) => n[0])
                            .join("")}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="text-[var(--dz-text)] font-medium text-sm">
                          {event.clubs?.name || "Unknown Club"}
                        </div>
                        <div className="text-[var(--dz-muted)] text-xs">
                          {event.clubs?.email || ""}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    <div>
                      <div className="text-[var(--dz-text)] font-medium text-sm mb-1">
                        {event.name}
                      </div>
                      <div className="text-[var(--dz-muted)] text-xs mb-1">
                        {event.event_type || ""}
                      </div>
                      <div className="text-[var(--dz-muted)] text-xs max-w-xs truncate">
                        {event.additional_details || ""}
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    <div>
                      <div className="text-[var(--dz-text)] text-sm">
                        {day(event.start_datetime)}
                      </div>
                      <div className="text-[var(--dz-muted)] text-xs">
                        {event.estimated_participants ?? 0} attendees
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="text-[var(--dz-text)] font-medium text-sm">
                      {event.estimated_budget !== null &&
                      event.estimated_budget !== undefined &&
                      event.estimated_budget !== ""
                        ? `₹${Number(event.estimated_budget).toLocaleString("en-IN")}`
                        : "—"}
                    </div>
                  </td>
                  <td className="p-4">
                    <StageBadge event={event} />
                  </td>
                  <td className="p-4">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`Review ${event.name}`}
                      onClick={() => setSelectedEvent(event)}
                    >
                      <Eye className="h-4 w-4" />
                      {event.status === "pending_approval" ||
                      event.status === "under_review"
                        ? "Review"
                        : "View"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <ReviewDialog
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onDone={reviewed}
      />
    </div>
  );
}
