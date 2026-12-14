"use client";

import type React from "react";
import { useMemo } from "react";
import {
  CalendarDays,
  CalendarPlus,
  Clock,
  Globe,
  MapPin,
  Share2,
  Ticket,
  Timer,
  Users,
} from "lucide-react";
import type { Palette } from "@/lib/utils/palette";
import { toneColors } from "@/lib/utils/mesh";
import { MeshCanvas } from "./MeshCanvas";
import { useThemeMode } from "./usePosterPalette";

export type RailSeats = {
  left: number;
  /** Seat cap, when the event has one (drives the bar). */
  limit: number | null;
  low: boolean;
};

/** One of the three seat segments: how many are still free. */
function seatSegments(seats: RailSeats) {
  if (seats.left <= 0) return 0;
  if (!seats.limit) return 3;
  return Math.max(1, Math.min(3, Math.ceil((seats.left / seats.limit) * 3)));
}

/**
 * The right-hand column of the Figma "Event detail" frame: a poster, then the
 * Registration card (when / where / price / seats / deadline, the primary
 * action, Share and Add to calendar). The card sits on a mesh gradient in the
 * poster's colours.
 */
export function EventRail({
  palette,
  poster,
  dateLabel,
  startPill,
  timeLabel,
  place,
  website,
  priceLabel,
  seats,
  deadline,
  note,
  action,
  footer,
  onShare,
  shareLabel,
  calendarHref,
}: {
  palette: Palette;
  poster: React.ReactNode;
  dateLabel: string;
  /** "In 71 days", "Today", … */
  startPill: string | null;
  timeLabel: string;
  place: string;
  website?: string | null;
  priceLabel: string;
  seats: RailSeats | null;
  deadline: { title: string; when: string } | null;
  /** Status line above the action (not shown for the plain open state). */
  note?: React.ReactNode;
  action: React.ReactNode;
  footer?: React.ReactNode;
  onShare: () => void;
  shareLabel: string;
  calendarHref: string;
}) {
  const mode = useThemeMode();
  const colors = useMemo(() => toneColors(palette, mode), [palette, mode]);
  const filled = seats ? seatSegments(seats) : 0;
  const mapsHref = place
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`
    : null;

  return (
    <div className="st-ev-rail">
      <div className="st-ev-poster order-1 lg:order-none">{poster}</div>

      <section
        className="st-ev-reg order-3 lg:order-none"
        data-mode={mode}
        aria-labelledby="reg-h"
      >
        <MeshCanvas
          colors={colors}
          width={56}
          height={56}
          fps={12}
          className="st-ev-reg-mesh"
        />
        <div className="st-ev-reg-body">
          <h2 id="reg-h" className="st-ev-reg-title">
            Registration
          </h2>
          <hr className="st-ev-rule" />

          <div className="st-ev-row">
            <CalendarDays aria-hidden />
            <span className="st-ev-row-main">{dateLabel}</span>
            {startPill && <span className="st-ev-chip">{startPill}</span>}
          </div>
          <div className="st-ev-row">
            <Clock aria-hidden />
            <span className="st-ev-row-main">{timeLabel}</span>
          </div>
          <div className="st-ev-row" data-soft={place ? undefined : "true"}>
            <MapPin aria-hidden />
            {mapsHref ? (
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="st-ev-row-main st-ev-link"
              >
                {place}
              </a>
            ) : (
              <span className="st-ev-row-main">Venue to be announced</span>
            )}
          </div>
          {website && (
            <div className="st-ev-row">
              <Globe aria-hidden />
              <a
                href={website}
                target="_blank"
                rel="noopener noreferrer"
                className="st-ev-row-main st-ev-link"
              >
                {website.replace(/^https?:\/\//, "")}
              </a>
            </div>
          )}
          <div className="st-ev-row">
            <Ticket aria-hidden />
            <span className="st-ev-row-main">{priceLabel}</span>
          </div>
          {seats && (
            <>
              <div className="st-ev-row">
                <Users aria-hidden />
                <span className="st-ev-row-main">
                  {seats.left > 0
                    ? `${seats.left} seats left`
                    : "No seats left"}
                </span>
                {seats.low && seats.left > 0 && (
                  <span className="st-ev-chip" data-tone="warn">
                    Only {seats.left} left
                  </span>
                )}
              </div>
              <div
                className="st-ev-seats"
                data-low={seats.low ? "true" : undefined}
                role="img"
                aria-label={`${seats.left} seats left`}
              >
                {[0, 1, 2].map((i) => (
                  <span key={i} data-on={i < filled ? "true" : undefined} />
                ))}
              </div>
            </>
          )}

          {deadline && (
            <div className="st-ev-deadline">
              <Timer aria-hidden />
              <div>
                <strong>{deadline.title}</strong>
                <span>{deadline.when}</span>
              </div>
            </div>
          )}

          {note}
          {action}
          {footer}

          <div className="st-ev-secondary">
            <button type="button" onClick={onShare}>
              <Share2 aria-hidden />
              {shareLabel}
            </button>
            <a href={calendarHref} target="_blank" rel="noopener noreferrer">
              <CalendarPlus aria-hidden />
              Add to calendar
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
