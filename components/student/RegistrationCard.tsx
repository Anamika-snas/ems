"use client";

import type React from "react";
import { useMemo } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import type { Palette } from "@/lib/utils/palette";
import { toneColors } from "@/lib/utils/mesh";
import { MeshCanvas } from "./MeshCanvas";
import { useThemeMode } from "./usePosterPalette";
import type {
  ActionTone,
  CardAction,
  CardState,
  PillTone,
} from "./registration-state";

// The card is small: 64×40 is plenty for a soft gradient, and 12 fps keeps
// several of them cheap.
const W = 64;
const H = 40;

/**
 * A card from the Figma "Registration state examples": heading + status pill,
 * one line of text, one full-width action. Its background is a mesh gradient
 * in the event poster's colours, tuned for light and dark.
 */
export function StateCard({
  palette,
  title,
  pill,
  pillTone,
  text,
  textTone,
  children,
  action,
  footer,
  stateKey,
}: {
  palette: Palette;
  title: string;
  pill: string;
  pillTone: PillTone;
  text: string;
  textTone?: "err";
  /** Extra content between the text and the action (e.g. pass inclusions). */
  children?: React.ReactNode;
  action: React.ReactNode;
  footer?: React.ReactNode;
  stateKey?: string;
}) {
  const mode = useThemeMode();
  const colors = useMemo(() => toneColors(palette, mode), [palette, mode]);
  return (
    <section
      className="st-rcard"
      data-mode={mode}
      data-state={stateKey}
      aria-live="polite"
    >
      <MeshCanvas
        colors={colors}
        width={W}
        height={H}
        fps={12}
        className="st-rcard-mesh"
      />
      <div className="st-rcard-body">
        <div className="st-rcard-head">
          <h3>{title}</h3>
          <span className="st-rcard-pill" data-tone={pillTone}>
            {pill}
          </span>
        </div>
        <p className="st-rcard-text" data-tone={textTone}>
          {text}
        </p>
        {children}
        {action}
        {footer}
      </div>
    </section>
  );
}

const actionClass = (tone: ActionTone) => `st-rcard-btn st-rcard-btn--${tone}`;

/** The state's action as a link or button. */
export function CardActionButton({
  action,
  onRegister,
  disabled,
}: {
  action: CardAction;
  onRegister: () => void;
  /** Extra reason to disable (e.g. a pass must be picked first). */
  disabled?: boolean;
}) {
  switch (action.kind) {
    case "link":
      return (
        <Link href={action.href} className={actionClass(action.tone)}>
          {action.label}
        </Link>
      );
    case "team":
      return (
        <a href="#team" className={actionClass(action.tone)}>
          {action.label}
        </a>
      );
    case "register":
      return (
        <button
          type="button"
          onClick={onRegister}
          disabled={disabled}
          className={actionClass(action.tone)}
        >
          {action.label}
        </button>
      );
    case "disabled":
      return (
        <button type="button" disabled className={actionClass(action.tone)}>
          {action.spinner && (
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
          )}
          {action.label}
        </button>
      );
  }
}

/** The registration card for the event page. */
export function RegistrationCard({
  palette,
  state,
  onRegister,
  onCancel,
  registerDisabled,
  cancelling,
  children,
}: {
  palette: Palette;
  state: CardState;
  onRegister: () => void;
  onCancel: () => void;
  registerDisabled?: boolean;
  cancelling?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <StateCard
      palette={palette}
      stateKey={state.key}
      title={state.title}
      pill={state.pill}
      pillTone={state.pillTone}
      text={state.text}
      textTone={state.textTone}
      action={
        <CardActionButton
          action={state.action}
          onRegister={onRegister}
          disabled={registerDisabled}
        />
      }
      footer={
        state.canCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={cancelling}
            className="st-rcard-cancel"
          >
            {cancelling ? "Cancelling…" : "Cancel registration"}
          </button>
        )
      }
    >
      {children}
    </StateCard>
  );
}

/** "Venue with address" card from the same Figma frame. */
export function VenueCard({
  palette,
  place,
}: {
  palette: Palette;
  place: string;
}) {
  const href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
  return (
    <StateCard
      palette={palette}
      stateKey="venue"
      title="Venue"
      pill="VENUE"
      pillTone="brand"
      text={place}
      action={
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={actionClass("soft")}
        >
          Open in Maps ↗
        </a>
      }
    />
  );
}
