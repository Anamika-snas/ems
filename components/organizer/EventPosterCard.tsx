"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Check,
  ExternalLink,
  Settings2,
  Share2,
} from "lucide-react";
import type { ClubEvent } from "@/components/club/types";
import {
  eventPhase,
  PHASE_LABEL,
  pickBanner,
  posterHues,
  shortRange,
} from "./format";

const STATUS_PILL: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "og-pill--wait" },
  pending_approval: { label: "Submitted", cls: "og-pill--warn" },
  under_review: { label: "Under review", cls: "og-pill--warn" },
  rejected: { label: "Changes needed", cls: "og-pill--bad" },
};

/** Poster card for one of the club's own events. */
export function EventPosterCard({ event }: { event: ClubEvent }) {
  const [copied, setCopied] = useState(false);
  const banner = pickBanner(event.banners);
  const [a, b] = posterHues(event.id);
  const phase = eventPhase(event.start_datetime, event.end_datetime);
  const approved = event.status === "approved";
  const pill = STATUS_PILL[event.status];
  const workspace = `/club/event/${event.id}`;
  const publicUrl = `/events/${event.id}`;

  const share = async () => {
    const url = `${window.location.origin}${publicUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: event.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // share sheet dismissed / clipboard blocked: nothing to do
    }
  };

  return (
    <article className="og-card">
      <Link
        href={workspace}
        className="og-card-poster block focus-visible:outline-none"
        aria-label={`Open ${event.name}`}
      >
        {banner ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={banner} alt="" loading="lazy" />
        ) : (
          <div
            className="og-card-type"
            style={{ ["--hue-a" as string]: a, ["--hue-b" as string]: b }}
          >
            <strong>{event.name}</strong>
            <small>
              {event.event_type === "paid" ? "Paid" : "Free"} ·{" "}
              {approved ? PHASE_LABEL[phase] : (pill?.label ?? event.status)}
            </small>
          </div>
        )}
        {pill && (
          <span className={`og-pill ${pill.cls} og-card-badge`}>
            {pill.label}
          </span>
        )}
        {approved && phase === "live" && (
          <span className="og-pill og-pill--ok og-card-badge">Live</span>
        )}
      </Link>
      <h3 className="og-card-name" title={event.name}>
        {event.name}
      </h3>
      <div className="og-card-foot">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="size-3.5" aria-hidden />
          {shortRange(event.start_datetime, event.end_datetime)}
        </span>
        <span className="flex items-center">
          {approved && (
            <>
              <Link
                href={publicUrl}
                className="og-icon-btn"
                aria-label="Open public page"
                title="Open public page"
              >
                <ExternalLink className="size-3.5" aria-hidden />
              </Link>
              <button
                type="button"
                onClick={share}
                className="og-icon-btn"
                aria-label={copied ? "Link copied" : "Share event link"}
                title={copied ? "Link copied" : "Share"}
              >
                {copied ? (
                  <Check className="size-3.5 text-green-600" aria-hidden />
                ) : (
                  <Share2 className="size-3.5" aria-hidden />
                )}
              </button>
            </>
          )}
          <Link
            href={workspace}
            className="og-icon-btn"
            aria-label="Manage event"
            title="Manage"
          >
            <Settings2 className="size-3.5" aria-hidden />
          </Link>
        </span>
      </div>
    </article>
  );
}
