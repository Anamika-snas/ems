"use client";
import logger from "@/lib/logger";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Eye,
  Check,
  X,
  CalendarDays,
  Users,
  DollarSign,
  FileText,
  ExternalLink,
} from "lucide-react";
import { db } from "@/lib/data/client";
type DBEvent = {
  id: string;
  name: string;
  status: string;
  start_datetime: string;
  end_datetime?: string | null;
  theme?: string | null;
  event_type?: string | null;
  additional_details?: string | null;
  estimated_budget?: number | string | null;
  estimated_participants?: number | null;
  event_blueprint?: string | null;
  club_id?: string | null;
  clubs?: {
    name: string | null;
    avatar_url: string | null;
    email: string | null;
  } | null;
};

// Admin approvals queue filters. "pending_approval" is the default view.
const FILTERS = [
  { value: "pending_approval", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];
type Decision = "approved" | "rejected";

export function ManageSelfHostedEvents() {
  const [events, setEvents] = useState<DBEvent[]>([]);
  const [filter, setFilter] = useState<Filter>("pending_approval");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<DBEvent | null>(null);

  useEffect(() => {
    let ignore = false;
    const loadEvents = async () => {
      // Every club-submitted event in the chosen state (global view).
      let query = db
        .from("events")
        .select(
          "id, name, status, start_datetime, end_datetime, theme, event_type, additional_details, estimated_budget, estimated_participants, event_blueprint, club_id, clubs(name, avatar_url, email)"
        )
        .eq("hosted", "self")
        .order("created_at", { ascending: false });
      if (filter !== "all") query = query.eq("status", filter);
      const { data, error } = await query;
      if (ignore) return;
      setLoading(false);
      if (error) {
        logger.error("Failed to load events:", error.message);
        setEvents([]);
      } else {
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
  }, [filter]);

  // Goes through /api/admin/events/[id], which checks the admin role on the
  // server before writing.
  const decide = async (eventId: string, status: Decision) => {
    setBusyId(eventId);
    setActionError(null);
    try {
      const res = await fetch(`/api/admin/events/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setActionError(body?.error || "Could not update the event.");
        return;
      }
      setEvents((prev) =>
        filter === "all"
          ? prev.map((e) => (e.id === eventId ? { ...e, status } : e))
          : prev.filter((e) => e.id !== eventId)
      );
    } catch (e) {
      logger.error("Event decision failed:", e);
      setActionError("Something went wrong. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "draft":
        return (
          <Badge className="bg-neutral-600 hover:bg-[var(--dz-surface-3)] text-white">
            Draft
          </Badge>
        );
      case "pending":
      case "pending_approval":
        return (
          <Badge className="bg-yellow-600 hover:bg-yellow-700 text-white">
            Pending
          </Badge>
        );
      case "approved":
        return (
          <Badge className="bg-green-600 hover:bg-green-700 text-white">
            Approved
          </Badge>
        );
      case "rejected":
        return (
          <Badge className="bg-red-600 hover:bg-red-700 text-white">
            Rejected
          </Badge>
        );
      default:
        return (
          <Badge className="bg-neutral-600 hover:bg-[var(--dz-surface-3)] text-white">
            Unknown
          </Badge>
        );
    }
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

      <Card className="bg-[var(--dz-surface-1)] border-[var(--dz-border)]">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[var(--dz-border)]">
                <th className="text-left p-4 text-[var(--dz-text)] font-medium">Club</th>
                <th className="text-left p-4 text-[var(--dz-text)] font-medium">
                  Event Details
                </th>
                <th className="text-left p-4 text-[var(--dz-text)] font-medium">
                  Date & Attendees
                </th>
                <th className="text-left p-4 text-[var(--dz-text)] font-medium">Budget</th>
                <th className="text-left p-4 text-[var(--dz-text)] font-medium">Status</th>
                <th className="text-left p-4 text-[var(--dz-text)] font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {!loading && events.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-sm text-[var(--dz-muted)]">
                    No events here.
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
                          src={event.clubs?.avatar_url || "/placeholder.svg"}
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
                        {new Date(event.start_datetime).toLocaleDateString()}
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
                        ? `₹${Number(event.estimated_budget).toLocaleString()}`
                        : "—"}
                    </div>
                  </td>
                  <td className="p-4">{getStatusBadge(event.status)}</td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`View ${event.name}`}
                        className="h-8 w-8 p-0 text-[var(--dz-info)] hover:text-[var(--dz-info)] hover:bg-[var(--dz-surface-3)]"
                        onClick={() => {
                          setSelectedEvent(event);
                          setViewOpen(true);
                        }}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      {/* Approve anything not approved; reject (or take back
                          an approval) for anything not rejected. */}
                      {event.status !== "approved" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyId === event.id}
                          aria-label={`Approve ${event.name}`}
                          title="Approve"
                          onClick={() => decide(event.id, "approved")}
                          className="h-8 w-8 p-0 text-[var(--dz-ok)] hover:text-[var(--dz-ok)] hover:bg-[var(--dz-surface-3)]"
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                      )}
                      {event.status !== "rejected" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyId === event.id}
                          aria-label={`${event.status === "approved" ? "Revoke approval for" : "Reject"} ${event.name}`}
                          title={event.status === "approved" ? "Revoke approval" : "Reject"}
                          onClick={() => {
                            if (
                              event.status === "approved" &&
                              !window.confirm(
                                `Take back approval for "${event.name}"? It will disappear from the public site.`
                              )
                            )
                              return;
                            decide(event.id, "rejected");
                          }}
                          className="h-8 w-8 p-0 text-[var(--dz-err)] hover:text-[var(--dz-err)] hover:bg-[var(--dz-surface-3)]"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* View Event Modal */}
      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-w-[90vw] xl:max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold">
              Event Details
            </DialogTitle>
          </DialogHeader>

          {/* Overview */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Card>
              <div className="p-4">
                <div className="text-sm font-medium flex items-center gap-2 mb-3">
                  <FileText className="h-4 w-4" /> Overview
                </div>
                <div className="space-y-2">
                  <div>
                    <p className="text-sm text-[var(--dz-muted)]">Name</p>
                    <p className="font-medium">{selectedEvent?.name ?? "—"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-[var(--dz-muted)]">Theme</p>
                    <p className="font-medium">{selectedEvent?.theme ?? "—"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-[var(--dz-muted)]">Event Type</p>
                    <Badge variant="secondary">
                      {selectedEvent?.event_type ?? "—"}
                    </Badge>
                  </div>
                </div>
              </div>
            </Card>

            <Card>
              <div className="p-4">
                <div className="text-sm font-medium flex items-center gap-2 mb-3">
                  <CalendarDays className="h-4 w-4" /> Schedule
                </div>
                <div className="space-y-2">
                  <div>
                    <p className="text-sm text-[var(--dz-muted)]">Start</p>
                    <p className="font-medium">
                      {selectedEvent?.start_datetime
                        ? new Date(
                            selectedEvent.start_datetime
                          ).toLocaleString()
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-[var(--dz-muted)]">End</p>
                    <p className="font-medium">
                      {selectedEvent?.end_datetime
                        ? new Date(selectedEvent.end_datetime).toLocaleString()
                        : "—"}
                    </p>
                  </div>
                </div>
              </div>
            </Card>

            <Card>
              <div className="p-4">
                <div className="text-sm font-medium flex items-center gap-2 mb-3">
                  <Users className="h-4 w-4" /> Participants
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-[var(--dz-muted)]">Estimated</span>
                    <span className="font-medium">
                      {selectedEvent?.estimated_participants ?? "—"}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          </div>

          {/* Budget */}
          <Card className="mt-4">
            <div className="p-4">
              <div className="text-sm font-medium flex items-center gap-2 mb-3">
                <DollarSign className="h-4 w-4" /> Budget
              </div>
              <div className="text-2xl font-bold text-[var(--dz-ok)]">
                {selectedEvent?.estimated_budget !== null &&
                selectedEvent?.estimated_budget !== undefined &&
                selectedEvent?.estimated_budget !== ""
                  ? `₹${Number(
                      selectedEvent.estimated_budget
                    ).toLocaleString()}`
                  : "—"}
              </div>
            </div>
          </Card>

          {/* Event Blueprint */}
          <Card className="mt-4">
            <div className="p-4">
              <div className="text-sm font-medium flex items-center gap-2 mb-3">
                <FileText className="h-4 w-4" /> Event Blueprint
              </div>
              {selectedEvent?.event_blueprint ? (
                <Button variant="outline" size="sm" asChild>
                  <a
                    href={selectedEvent.event_blueprint}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Open Blueprint
                  </a>
                </Button>
              ) : (
                <p className="text-sm text-[var(--dz-muted)]">No file uploaded</p>
              )}
            </div>
          </Card>
        </DialogContent>
      </Dialog>
    </div>
  );
}
