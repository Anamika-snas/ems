"use client";
import logger from "@/lib/logger";

import { useEffect, useCallback, useState } from "react";
import { db } from "@/lib/data/client";
import type { ClubEvent, CalendarEvent } from "./types";
import { useSessionLoading, useSessionState } from "@/lib/session-state";

export function useClubEvents(sessionUserId: string | null) {
  const key = sessionUserId && `club-events:${sessionUserId}`;
  const [iicEvents, setIicEvents] = useSessionState<ClubEvent[]>(
    key && `${key}:iic`,
    []
  );
  const [selfEvents, setSelfEvents] = useSessionState<ClubEvent[]>(
    key && `${key}:self`,
    []
  );
  const [calendarEvents, setCalendarEvents] = useSessionState<CalendarEvent[]>(
    key && `${key}:calendar`,
    []
  );
  const [isLoading, setIsLoading] = useSessionLoading(
    key && `${key}:loading`,
    true
  );

  const [error, setError] = useState<string | null>(null);

  const fetchEvents = useCallback(async () => {
    if (!sessionUserId) return;
    setIsLoading(true);

    try {
      // IIC events for this club
      const { data: iicData, error: iicErr } = await db
        .from("events")
        .select(
          "id, name, start_datetime, end_datetime, event_type, status, created_at, description, semester, quarter, date_range, hosted, clubs(owner_id), club_id"
        )
        .eq("hosted", "iic")
        .eq("club_id", sessionUserId)
        .eq("status", "approved")
        .order("created_at", { ascending: false });
      if (iicErr) logger.error("IIC error:", iicErr.message);
      else setIicEvents((iicData || []) as ClubEvent[]);

      // Self-hosted events
      const { data: selfData, error: selfErr } = await db
        .from("events")
        .select(
          "id, name, start_datetime, end_datetime, event_type, status, created_at, banners, venue, hosted, clubs(owner_id), club_id"
        )
        .eq("hosted", "self")
        .eq("club_id", sessionUserId)
        .order("created_at", { ascending: false });
      if (selfErr) logger.error("Self-hosted error:", selfErr.message);
      else setSelfEvents((selfData || []) as ClubEvent[]);

      // Calendar events with nested event data
      const { data: calendarData, error: calendarErr } = await db
        .from("club_event_calendar")
        .select(
          `id, event_id, club_id, added_at, report_status, reviewer_comment, review_request,
          events (
            id, name, start_datetime, end_datetime, event_type, status,
            created_at, description, semester, quarter, date_range, hosted, archived_at
          )`
        )
        .eq("club_id", sessionUserId)
        .order("added_at", { ascending: false });
      if (calendarErr) logger.error("Calendar error:", calendarErr.message);
      setError(
        iicErr || selfErr || calendarErr
          ? "Your events didn't load. Check your connection and try again."
          : null
      );

      // Enrich each calendar entry with its after_event_report
      const enriched = await Promise.all(
        (calendarData || []).map(async (item) => {
          const { data: reportData } = await db
            .from("after_event_reports")
            .select("report_submitted, media_uploaded, social_media_promoted")
            .eq("event_id", item.event_id)
            .eq("submitted_by", sessionUserId)
            .maybeSingle();
          // Extract the first event from the array (or undefined if empty/null)
          const eventData = (
            Array.isArray(item.events) && item.events.length > 0
              ? item.events[0]
              : (item.events ?? undefined)
          ) as ClubEvent | undefined;
          return {
            id: item.id,
            event_id: item.event_id,
            club_id: item.club_id,
            added_at: item.added_at,
            report_status: item.report_status,
            reviewer_comment: item.reviewer_comment,
            review_request: item.review_request,
            event: eventData,
            after_event_report: reportData || undefined,
          } as CalendarEvent;
        })
      );
      if (!calendarErr)
        setCalendarEvents(
          enriched.filter(
            (c) =>
              !(c.event as { archived_at?: string | null } | undefined)
                ?.archived_at
          )
        );
    } catch (error) {
      logger.error("Error fetching events:", error);
    } finally {
      setIsLoading(false);
    }
  }, [
    sessionUserId,
    setCalendarEvents,
    setIicEvents,
    setIsLoading,
    setSelfEvents,
  ]);

  // Initial fetch + re-fetch when auth resolves
  useEffect(() => {
    if (!sessionUserId) {
      setIsLoading(false);
      return;
    }

    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchEvents();
  }, [sessionUserId, fetchEvents, setIsLoading]);

  // Re-fetch when window regains focus
  useEffect(() => {
    const onFocus = () => {
      if (sessionUserId) fetchEvents();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [sessionUserId, fetchEvents]);

  // Calendar mutations — kept here so they share the same fetchEvents reference
  const addToCalendar = async (eventId: string) => {
    if (!sessionUserId) return;
    const { data: existing } = await db
      .from("club_event_calendar")
      .select("id")
      .eq("event_id", eventId)
      .eq("club_id", sessionUserId)
      .maybeSingle();
    if (existing) {
      alert("This event is already in your calendar");
      return;
    }
    const { error } = await db.from("club_event_calendar").insert({
      event_id: eventId,
      club_id: sessionUserId,
      report_status: "Not Submitted",
    });
    if (error) {
      logger.error("Error adding to calendar:", error);
      alert("Failed to add event to calendar");
      return;
    }
    await fetchEvents();
  };

  const removeFromCalendar = async (eventId: string) => {
    if (!sessionUserId) return;
    const { data: entry } = await db
      .from("club_event_calendar")
      .select("id")
      .eq("event_id", eventId)
      .eq("club_id", sessionUserId)
      .maybeSingle();
    if (!entry) {
      alert("Event not found in calendar");
      return;
    }
    const { error } = await db
      .from("club_event_calendar")
      .delete()
      .eq("id", entry.id);
    if (error) {
      logger.error("Error removing from calendar:", error);
      alert("Failed to remove event from calendar");
      return;
    }
    await fetchEvents();
  };

  const removeFromCalendarById = async (calendarRowId: string) => {
    const { error } = await db
      .from("club_event_calendar")
      .delete()
      .eq("id", calendarRowId);
    if (!error) await fetchEvents();
  };

  const isEventInCalendar = (eventId: string) =>
    calendarEvents.some((ce) => ce.event_id === eventId);

  return {
    iicEvents,
    selfEvents,
    calendarEvents,
    isLoading,
    error,
    fetchEvents,
    addToCalendar,
    removeFromCalendar,
    removeFromCalendarById,
    isEventInCalendar,
  };
}
