"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  selectFit,
  Alert,
  Loading,
  NeedsMigration,
  Pill,
  Section,
  Stats,
  Table,
  day,
  inputCls,
  num,
  send,
  useApi,
  when,
} from "./kit";

type Cert = {
  id: string;
  participant_name: string;
  participant_email: string | null;
  roll_no: string | null;
  kind: "participation" | "winner";
  position: string | null;
  serial: string;
  status: "draft" | "published";
  issued_at: string | null;
  revoked_at?: string | null;
  revoke_reason?: string | null;
  events: { name: string; start_datetime: string | null } | null;
  clubs: { name: string } | null;
};
type Result = {
  id: string;
  name: string;
  end_datetime: string | null;
  start_datetime: string | null;
  clubs: { name: string } | null;
  event_winners: {
    position: number;
    name: string;
    roll_no: string | null;
    team_name: string | null;
    prize: string | null;
  }[];
};
type Data = {
  available: boolean;
  revocation: boolean;
  summary: {
    issued: number;
    drafts: number;
    revoked: number;
    winners: number;
    participation: number;
  };
  byClub: { club: string; issued: number; revoked: number }[];
  certificates: Cert[];
  results: Result[];
};

/**
 * Certificate oversight: what was issued by whom, results waiting for the
 * admin to verify, and revoking a wrong certificate (with a reason; the
 * public check page then says "revoked").
 */
export function CertificatesAdmin() {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("all");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const api = useApi<Data>(
    `/api/admin/certificates?status=${status}&q=${encodeURIComponent(term)}`
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (api.error) return <Alert>{api.error}</Alert>;
  if (!api.data) return <Loading />;
  if (!api.data.available)
    return <NeedsMigration file="20261215010000_event_certificates.sql" />;
  const d = api.data;

  const revoke = async (c: Cert) => {
    const reason = window.prompt(
      `Revoke ${c.serial} (${c.participant_name})? Give the reason:`
    );
    if (!reason || reason.trim().length < 5) return;
    setBusy(c.id);
    setErr(null);
    const r = await send("/api/admin/certificates", "PATCH", {
      id: c.id,
      action: "revoke",
      reason: reason.trim(),
    });
    setBusy(null);
    if (!r.ok) return setErr(r.error ?? "Could not revoke.");
    void api.reload();
  };
  const restore = async (c: Cert) => {
    if (!window.confirm(`Make ${c.serial} valid again?`)) return;
    setBusy(c.id);
    const r = await send("/api/admin/certificates", "PATCH", {
      id: c.id,
      action: "restore",
    });
    setBusy(null);
    if (!r.ok) return setErr(r.error ?? "Could not restore.");
    void api.reload();
  };
  const publishResults = async (ev: Result) => {
    if (
      !window.confirm(`Publish the winners of "${ev.name}" on the public site?`)
    )
      return;
    setBusy(ev.id);
    const r = await send(`/api/admin/events/${ev.id}/review`, "POST", {
      action: "publish_results",
    });
    setBusy(null);
    if (!r.ok) return setErr(r.error ?? "Could not publish.");
    void api.reload();
  };

  return (
    <div className="flex flex-col gap-8">
      <Stats
        items={[
          { label: "Valid certificates", value: num(d.summary.issued) },
          { label: "Participation", value: num(d.summary.participation) },
          { label: "Winners", value: num(d.summary.winners) },
          { label: "Drafts (not issued)", value: num(d.summary.drafts) },
          {
            label: "Revoked",
            value: num(d.summary.revoked),
            tone: d.summary.revoked ? "err" : undefined,
          },
          {
            label: "Results to verify",
            value: num(d.results.length),
            tone: d.results.length ? "warn" : undefined,
          },
        ]}
      />
      {!d.revocation && (
        <NeedsMigration file="20261217010000_admin_operations.sql (to revoke certificates)" />
      )}
      {err && <Alert>{err}</Alert>}

      {d.results.length > 0 && (
        <Section title="Winners waiting for verification">
          <ul className="flex flex-col gap-3">
            {d.results.map((ev) => (
              <li
                key={ev.id}
                className="rounded-xl border border-[var(--dz-border)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-[var(--dz-text)]">
                      {ev.name}
                    </p>
                    <p className="text-xs text-[var(--dz-muted)]">
                      {ev.clubs?.name} · ended{" "}
                      {day(ev.end_datetime ?? ev.start_datetime)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => publishResults(ev)}
                    disabled={busy === ev.id}
                  >
                    Verify &amp; publish
                  </Button>
                </div>
                <ol className="mt-2 space-y-0.5 text-sm">
                  {[...ev.event_winners]
                    .sort((a, b) => a.position - b.position)
                    .map((w, i) => (
                      <li key={i} className="text-[var(--dz-text)]">
                        <span className="mr-2 tabular-nums text-[var(--dz-muted)]">
                          #{w.position}
                        </span>
                        {w.team_name ? `${w.team_name} · ` : ""}
                        {w.name}{" "}
                        {w.roll_no && (
                          <span className="font-mono text-xs text-[var(--dz-muted)]">
                            {w.roll_no}
                          </span>
                        )}
                        {w.prize && (
                          <span className="text-[var(--dz-muted)]">
                            {" "}
                            · {w.prize}
                          </span>
                        )}
                      </li>
                    ))}
                </ol>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Issued by club">
        <Table
          head={["Club", "Issued", "Revoked"]}
          isEmpty={!d.byClub.length}
          empty="No certificates issued yet."
        >
          {d.byClub.map((c) => (
            <tr key={c.club}>
              <td className="text-[var(--dz-text)]">{c.club}</td>
              <td className="tabular-nums">{num(c.issued)}</td>
              <td className="tabular-nums">{num(c.revoked)}</td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section title="Certificates">
        <div className="mb-3 flex flex-wrap gap-2">
          <label className="relative min-w-[min(14rem,100%)] flex-1 sm:max-w-xs">
            <span className="sr-only">Search</span>
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--dz-muted)]"
              aria-hidden
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, roll number or serial"
              className={`${inputCls} pl-8`}
            />
          </label>
          <select
            aria-label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className={selectFit}
          >
            <option value="all">All</option>
            <option value="published">Valid</option>
            <option value="winner">Winners</option>
            <option value="draft">Drafts</option>
            <option value="revoked">Revoked</option>
          </select>
        </div>
        <Table
          head={["Serial", "Student", "Event", "Type", "Issued", "Status", ""]}
          isEmpty={!d.certificates.length}
          empty="No certificates match."
        >
          {d.certificates.map((c) => (
            <tr key={c.id} aria-busy={busy === c.id}>
              <td className="font-mono text-xs">{c.serial}</td>
              <td>
                <p className="text-[var(--dz-text)]">{c.participant_name}</p>
                <p className="font-mono text-xs text-[var(--dz-muted)]">
                  {c.roll_no ?? c.participant_email ?? ""}
                </p>
              </td>
              <td className="text-[var(--dz-muted)]">
                {c.events?.name}
                <span className="block text-xs">{c.clubs?.name}</span>
              </td>
              <td className="text-[var(--dz-muted)]">
                {c.kind === "winner"
                  ? `Winner${c.position ? ` · ${c.position}` : ""}`
                  : "Participation"}
              </td>
              <td className="whitespace-nowrap text-xs text-[var(--dz-muted)]">
                {c.issued_at ? when(c.issued_at) : "—"}
              </td>
              <td>
                {c.revoked_at ? (
                  <span title={c.revoke_reason ?? ""}>
                    <Pill tone="err">Revoked</Pill>
                  </span>
                ) : c.status === "published" ? (
                  <Pill tone="ok">Valid</Pill>
                ) : (
                  <Pill>Draft</Pill>
                )}
              </td>
              <td className="whitespace-nowrap text-right text-xs">
                {c.status === "published" && (
                  <Link
                    href={`/certificate/${c.id}`}
                    target="_blank"
                    className="mr-3 inline-flex items-center gap-1 text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
                  >
                    <ExternalLink className="size-3.5" aria-hidden /> Check page
                  </Link>
                )}
                {d.revocation &&
                  c.status === "published" &&
                  (c.revoked_at ? (
                    <button
                      type="button"
                      onClick={() => restore(c)}
                      className="text-[var(--dz-accent)] hover:underline"
                    >
                      Restore
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => revoke(c)}
                      className="text-[var(--dz-err)] hover:underline"
                    >
                      Revoke
                    </button>
                  ))}
              </td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-xs text-[var(--dz-muted)]">
          Each serial is unique; anyone can check a certificate at its check
          page. Showing up to 500.
        </p>
      </Section>
    </div>
  );
}
