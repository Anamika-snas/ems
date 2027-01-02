"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Award, Eye, Loader2, Send, Trash2, Undo2, X } from "lucide-react";
import { useClubEvents } from "@/components/club/useClubEvents";
import { clubApi, shortDate } from "@/components/club/clubApi";
import { EmptyCard, Page } from "@/components/shell/Page";
import { CertificateSheet } from "@/components/certificates/CertificateSheet";
import {
  CERT_TEMPLATES,
  positionLabel,
  type CertTemplate,
  type Certificate,
} from "@/lib/certificates";
import { useSessionState } from "@/lib/session-state";
import { stackLabels } from "@/lib/stack-labels";

type EventInfo = {
  id: string;
  name: string;
  start_datetime: string | null;
  end_datetime: string | null;
  club_name: string | null;
};
type State = {
  available: boolean;
  event: EventInfo;
  ended?: boolean;
  certificates: Certificate[];
  candidates: { attended: number; registered: number; winners: number } | null;
};
type Source = "attended" | "registered" | "none";

/** Club certificates: generate from records, preview, publish to students. */
export default function ClubCertificatesPage() {
  const { data: session, status: auth } = useSession();
  const {
    selfEvents,
    isLoading,
    error: eventsError,
  } = useClubEvents(auth === "loading" ? null : (session?.user?.id ?? null));
  const [now] = useState(() => Date.now());
  const ended = useMemo(
    () =>
      selfEvents
        .filter(
          (e) =>
            e.status === "approved" &&
            new Date(e.end_datetime || e.start_datetime).getTime() < now
        )
        .sort((a, b) => b.start_datetime.localeCompare(a.start_datetime)),
    [selfEvents, now]
  );

  const [eventId, setEventId] = useSessionState("club:certificates:event", "");
  const [state, setState] = useSessionState<State | null>(
    eventId ? `club:certificates:${eventId}` : null,
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [template, setTemplate] = useState<CertTemplate>("classic");
  const [source, setSource] = useState<Source>("attended");
  const [winners, setWinners] = useState(true);
  const [preview, setPreview] = useState<Certificate | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    (id: string) => {
      setError(null);
      setNotice(null);
      if (!id) return;
      clubApi<State>(`/api/club/certificates?eventId=${id}`)
        .then((s) => {
          setState(s);
          const t = s.certificates[0]?.template;
          if (t) setTemplate(t);
        })
        .catch((e: Error) => setError(e.message));
    },
    [setState]
  );
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => load(eventId), [eventId, load]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  };
  const setCerts = (certificates: Certificate[]) =>
    setState((s) => (s ? { ...s, certificates } : s));

  const generate = () =>
    run("generate", async () => {
      const d = await clubApi<{ added: number; certificates: Certificate[] }>(
        "/api/club/certificates",
        {
          method: "POST",
          body: JSON.stringify({ eventId, template, source, winners }),
        }
      );
      setCerts(d.certificates);
      setNotice(
        d.added
          ? `${d.added} draft certificate${d.added === 1 ? "" : "s"} created. Check them, then publish.`
          : "Nobody new to add: everyone already has a certificate."
      );
    });

  const patch = (
    action: "publish" | "unpublish" | "template",
    ids?: string[]
  ) =>
    run(`${action}:${ids?.join() ?? "all"}`, async () => {
      const d = await clubApi<{ certificates: Certificate[] }>(
        "/api/club/certificates",
        {
          method: "PATCH",
          body: JSON.stringify({
            eventId,
            action,
            ids,
            template: action === "template" ? template : undefined,
          }),
        }
      );
      setCerts(d.certificates);
      if (action === "publish")
        setNotice("Published. Students see them under Certificates now.");
    });

  const remove = (c: Certificate) =>
    run(`del:${c.id}`, async () => {
      await clubApi(`/api/club/certificates?eventId=${eventId}&id=${c.id}`, {
        method: "DELETE",
      });
      setCerts(state!.certificates.filter((x) => x.id !== c.id));
    });

  const certs = state?.certificates ?? [];
  const drafts = certs.filter((c) => c.status === "draft");
  const published = certs.length - drafts.length;
  const mixed = certs.some((c) => c.template !== template);

  const sheetOf = (c: Certificate) => ({
    ...c,
    event_name: state!.event.name,
    event_date: state!.event.start_datetime,
    club_name: state!.event.club_name,
  });
  const sample = state && {
    participant_name: "Student Name",
    roll_no: "24R21A0000",
    kind: "participation" as const,
    position: null,
    template,
    serial: "EMS-0000-PREVIEW",
    issued_at: null,
    event_name: state.event.name,
    event_date: state.event.start_datetime,
    club_name: state.event.club_name,
  };

  return (
    <Page
      title="Certificates"
      sub="Make certificates for an event that has ended, check them, then publish. Students download them from their Certificates page."
    >
      <div className="og-paper p-5">
        <label className="block max-w-xl">
          <span className="og-label">Event</span>
          <select
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className="og-input mt-1.5 h-10"
            disabled={isLoading}
          >
            <option value="">
              {isLoading
                ? "Loading your events…"
                : eventsError && !ended.length
                  ? "Your events didn't load"
                  : ended.length
                    ? "Pick an event that has ended"
                    : "No finished approved events yet"}
            </option>
            {ended.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} · {shortDate(e.start_datetime)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {eventsError && (
        <p role="alert" className="text-sm text-red-300">
          {eventsError}
        </p>
      )}

      {!eventId && !isLoading && !(eventsError && !ended.length) && (
        <EmptyCard
          Icon={Award}
          title={
            ended.length ? "Pick an event to start" : "No finished events yet"
          }
          text="Choose a template, pick who gets one, then review and publish."
        />
      )}

      {error && <p className="text-sm text-red-300">{error}</p>}
      {notice && <p className="text-sm text-emerald-300">{notice}</p>}

      {eventId && !state && !error && (
        <div className="og-skel h-64 rounded-xl" />
      )}

      {state && !state.available && (
        <div className="og-note og-note--info p-4 text-sm">
          Certificates need a one-time database update (the{" "}
          <code>event_certificates</code> table). Ask the admin to apply it.
        </div>
      )}

      {state?.available && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex min-w-0 flex-col gap-4">
            {/* 1. Template */}
            <section className="og-paper rounded-xl p-4">
              <h2 className="text-sm font-semibold">1. Template</h2>
              <div
                className="mt-3 grid grid-cols-3 gap-3"
                role="radiogroup"
                aria-label="Template"
              >
                {CERT_TEMPLATES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    role="radio"
                    aria-checked={template === t.value}
                    onClick={() => setTemplate(t.value)}
                    className={`rounded-lg border p-2 text-left transition-colors ${
                      template === t.value
                        ? "border-[var(--og-violet-2)] bg-white/[0.03]"
                        : "border-[var(--og-paper-line)] hover:border-white/20"
                    }`}
                  >
                    {sample && (
                      <div className="pointer-events-none overflow-hidden rounded">
                        <CertificateSheet
                          c={{ ...sample, template: t.value }}
                        />
                      </div>
                    )}
                    <span className="mt-2 block text-sm font-medium">
                      {t.label}
                    </span>
                    <span className="block text-xs text-[var(--og-paper-muted)]">
                      {t.hint}
                    </span>
                  </button>
                ))}
              </div>
              {certs.length > 0 && mixed && (
                <button
                  type="button"
                  className="og-ghost mt-3 h-9 px-3 text-sm"
                  disabled={busy !== null}
                  onClick={() => patch("template")}
                >
                  Use {CERT_TEMPLATES.find((t) => t.value === template)?.label}{" "}
                  for all {certs.length}
                </button>
              )}
            </section>

            {/* 2. Who */}
            <section className="og-paper rounded-xl p-4">
              <h2 className="text-sm font-semibold">2. Who gets one</h2>
              {!state.ended ? (
                <p className="mt-2 text-sm text-[var(--og-paper-muted)]">
                  This event hasn&apos;t ended yet.
                </p>
              ) : (
                <>
                  <fieldset className="mt-3 flex flex-col gap-2 text-sm">
                    <legend className="sr-only">
                      Participation certificates
                    </legend>
                    {(
                      [
                        [
                          "attended",
                          `Everyone marked present (${state.candidates?.attended ?? 0})`,
                        ],
                        [
                          "registered",
                          `Everyone confirmed (${state.candidates?.registered ?? 0})`,
                        ],
                        ["none", "No participation certificates"],
                      ] as const
                    ).map(([v, label]) => (
                      <label key={v} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="source"
                          checked={source === v}
                          onChange={() => setSource(v)}
                          className="accent-[#6d5ee8]"
                        />
                        {label}
                      </label>
                    ))}
                    <label className="mt-1 flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={winners}
                        onChange={(e) => setWinners(e.target.checked)}
                        className="accent-[#6d5ee8]"
                      />
                      Winner certificates ({state.candidates?.winners ?? 0} from
                      Results)
                    </label>
                  </fieldset>
                  {state.candidates?.attended === 0 &&
                    source === "attended" && (
                      <p className="mt-2 text-xs text-amber-300">
                        No attendance marked yet.{" "}
                        <Link
                          href={`/club/event/${eventId}#participants`}
                          className="underline"
                        >
                          Mark attendance
                        </Link>{" "}
                        or pick confirmed registrations.
                      </p>
                    )}
                  <button
                    type="button"
                    className="og-btn mt-4 h-10 px-4"
                    disabled={busy !== null || (source === "none" && !winners)}
                    onClick={generate}
                  >
                    {busy === "generate" && (
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                    )}
                    Create drafts
                  </button>
                  <p className="mt-2 text-xs text-[var(--og-paper-muted)]">
                    Running this again only adds people who don&apos;t have one
                    yet.
                  </p>
                </>
              )}
            </section>

            {/* 3. Review */}
            <section className="og-paper overflow-hidden rounded-xl">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--og-paper-line)] px-4 py-3">
                <h2 className="text-sm font-semibold">
                  3. Review and publish{" "}
                  <span className="font-normal text-[var(--og-paper-muted)]">
                    {published} published · {drafts.length} draft
                  </span>
                </h2>
                <button
                  type="button"
                  className="og-btn h-9 px-3 text-sm"
                  disabled={busy !== null || drafts.length === 0}
                  onClick={() => patch("publish")}
                >
                  <Send className="size-4" aria-hidden />
                  Publish {drafts.length || ""} draft
                  {drafts.length === 1 ? "" : "s"}
                </button>
              </div>
              <div className="relative overflow-x-auto">
                <table
                  className="og-table w-full min-w-[640px] tbl-stack tbl-act"
                  style={stackLabels(["Name", "Type", "Serial", "Status", ""])}
                >
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Type</th>
                      <th>Serial</th>
                      <th>Status</th>
                      <th>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {certs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-10 text-center text-[var(--og-paper-muted)]"
                        >
                          No certificates yet. Create drafts above.
                        </td>
                      </tr>
                    ) : (
                      certs.map((c) => (
                        <tr key={c.id}>
                          <td>
                            <span className="block font-medium">
                              {c.participant_name}
                            </span>
                            {c.roll_no && (
                              <span className="block font-mono text-xs text-[var(--og-paper-muted)]">
                                {c.roll_no}
                              </span>
                            )}
                          </td>
                          <td>
                            {c.kind === "winner"
                              ? `Winner${c.position ? ` · ${positionLabel(c.position)}` : ""}`
                              : "Participation"}
                          </td>
                          <td className="font-mono text-xs">{c.serial}</td>
                          <td>
                            <span
                              className={`og-pill ${c.status === "published" ? "og-pill--ok" : ""}`}
                            >
                              {c.status === "published" ? "Published" : "Draft"}
                            </span>
                          </td>
                          <td>
                            <span className="flex justify-end gap-1">
                              <IconAction
                                label="Preview"
                                onClick={() => setPreview(c)}
                              >
                                <Eye className="size-4" />
                              </IconAction>
                              {c.status === "draft" ? (
                                <>
                                  <IconAction
                                    label="Publish"
                                    disabled={busy !== null}
                                    onClick={() => patch("publish", [c.id])}
                                  >
                                    <Send className="size-4" />
                                  </IconAction>
                                  <IconAction
                                    label="Delete draft"
                                    danger
                                    disabled={busy !== null}
                                    onClick={() => remove(c)}
                                  >
                                    <Trash2 className="size-4" />
                                  </IconAction>
                                </>
                              ) : (
                                <IconAction
                                  label="Unpublish"
                                  disabled={busy !== null}
                                  onClick={() => patch("unpublish", [c.id])}
                                >
                                  <Undo2 className="size-4" />
                                </IconAction>
                              )}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <aside className="lg:sticky lg:top-20 lg:self-start">
            <p className="og-label mb-2">Preview</p>
            {sample && (
              <div className="overflow-hidden rounded-lg shadow-lg shadow-black/30">
                <CertificateSheet c={preview ? sheetOf(preview) : sample} />
              </div>
            )}
            <p className="mt-2 text-xs text-[var(--og-muted)]">
              {preview
                ? `Showing ${preview.participant_name}.`
                : "Sample data. Press the eye on a row to see a real one."}
            </p>
            {preview?.status === "published" && (
              <Link
                href={`/certificate/${preview.id}`}
                target="_blank"
                className="og-ghost mt-3 h-9 px-3 text-sm"
              >
                Open printable page
              </Link>
            )}
          </aside>
        </div>
      )}

      {preview && state && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Certificate preview"
          className="fixed inset-0 z-[80] grid place-items-center bg-black/80 p-4 lg:hidden"
          onClick={() => setPreview(null)}
        >
          <button
            type="button"
            aria-label="Close preview"
            className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-white/10 text-white"
          >
            <X className="size-5" />
          </button>
          <div
            className="w-full max-w-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <CertificateSheet c={sheetOf(preview)} />
          </div>
        </div>
      )}
    </Page>
  );
}

function IconAction({
  label,
  danger,
  disabled,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid size-8 place-items-center rounded-md text-[var(--og-paper-muted)] disabled:opacity-40 ${
        danger
          ? "hover:bg-red-500/10 hover:text-red-300"
          : "hover:bg-white/5 hover:text-[var(--og-paper-text)]"
      }`}
    >
      {children}
    </button>
  );
}
