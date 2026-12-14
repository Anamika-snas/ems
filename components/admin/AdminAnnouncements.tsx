"use client";

import type React from "react";
import { useMemo, useState } from "react";
import { Eye, EyeOff, Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ANNOUNCEMENT_KINDS,
  AUDIENCES,
  AUDIENCE_LABEL,
  KIND_LABEL,
  type Announcement,
  type AnnouncementKind,
  type Audience,
} from "@/lib/announcements";
import type { AdminClub } from "@/app/api/admin/clubs/route";
import {
  Alert,
  Field,
  Loading,
  Pill,
  Section,
  inputCls,
  selectCls,
  send,
  useApi,
  when,
} from "./kit";

type Dept = { id: string; name: string; code: string };

/** datetime-local (IST) → ISO with offset, or null. */
const iso = (v: string) => (v ? `${v}:00+05:30` : null);

function state(a: Announcement): {
  label: string;
  tone: "ok" | "warn" | "muted";
} {
  const now = Date.now();
  if (!a.is_active) return { label: "Hidden", tone: "muted" };
  if (a.publish_at && Date.parse(a.publish_at) > now)
    return { label: "Scheduled", tone: "warn" };
  if (a.expires_at && Date.parse(a.expires_at) <= now)
    return { label: "Expired", tone: "muted" };
  return { label: "Live", tone: "ok" };
}

/**
 * Admin announcements: post to everyone or chosen groups, schedule and
 * expire, see how many people opened each, and hide any notice (clubs'
 * too). Uses the existing notification feed students and clubs read.
 */
export function AdminAnnouncements() {
  const api = useApi<{ announcements: Announcement[] }>(
    "/api/admin/announcements"
  );
  const clubs = useApi<{ clubs: AdminClub[] }>("/api/admin/clubs");
  const depts = useApi<{ departments: Dept[] }>("/api/admin/departments");
  const [f, setF] = useState({
    title: "",
    body: "",
    audience: "all" as Audience,
    kind: "general" as AnnouncementKind,
    clubs: [] as string[],
    departments: [] as string[],
    publish: "",
    expires: "",
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [scope, setScope] = useState<"college" | "clubs">("college");

  const list = useMemo(
    () =>
      (api.data?.announcements ?? []).filter((a) =>
        scope === "college" ? !a.club_id : !!a.club_id
      ),
    [api.data, scope]
  );

  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("new");
    setErr(null);
    setOk(null);
    const r = await send("/api/admin/announcements", "POST", {
      title: f.title.trim(),
      body: f.body.trim(),
      audience: f.audience,
      kind: f.kind,
      targets: {
        ...(f.audience === "selected_clubs" ? { clubs: f.clubs } : {}),
        ...(f.audience === "departments" ? { departments: f.departments } : {}),
      },
      publish_at: iso(f.publish),
      expires_at: iso(f.expires),
    });
    setBusy(null);
    if (!r.ok) return setErr(r.error ?? "Could not post.");
    setOk(f.publish ? "Scheduled." : "Posted.");
    setF({ ...f, title: "", body: "", publish: "", expires: "" });
    void api.reload();
  };

  const toggle = async (a: Announcement) => {
    setBusy(a.id);
    const r = await send(`/api/admin/announcements/${a.id}`, "PATCH", {
      is_active: !a.is_active,
    });
    setBusy(null);
    if (!r.ok) return setErr(r.error ?? "Could not update.");
    void api.reload();
  };

  const pick = (key: "clubs" | "departments", id: string) =>
    setF((x) => ({
      ...x,
      [key]: x[key].includes(id)
        ? x[key].filter((v) => v !== id)
        : [...x[key], id],
    }));

  return (
    <div className="flex flex-col gap-8">
      <form
        onSubmit={post}
        className="grid gap-3 rounded-xl border border-[var(--dz-border)] p-4 lg:grid-cols-4"
        aria-busy={busy === "new"}
      >
        <Field label="Send to" className="lg:col-span-2">
          <select
            value={f.audience}
            onChange={(e) =>
              setF({ ...f, audience: e.target.value as Audience })
            }
            className={selectCls}
          >
            {AUDIENCES.map((a) => (
              <option key={a} value={a}>
                {AUDIENCE_LABEL[a]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Type" className="lg:col-span-2">
          <select
            value={f.kind}
            onChange={(e) =>
              setF({ ...f, kind: e.target.value as AnnouncementKind })
            }
            className={selectCls}
          >
            {ANNOUNCEMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </Field>

        {f.audience === "selected_clubs" && (
          <fieldset className="lg:col-span-4">
            <legend className="mb-1 text-xs text-[var(--dz-muted)]">
              Clubs ({f.clubs.length} picked)
            </legend>
            <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
              {(clubs.data?.clubs ?? [])
                .filter((c) => c.status === "active")
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={f.clubs.includes(c.id)}
                    onClick={() => pick("clubs", c.id)}
                    className={`rounded-full border px-2.5 py-1 text-xs ${f.clubs.includes(c.id) ? "border-[var(--dz-accent)] text-[var(--dz-text)]" : "border-[var(--dz-border)] text-[var(--dz-muted)]"}`}
                  >
                    {c.name}
                  </button>
                ))}
            </div>
          </fieldset>
        )}
        {f.audience === "departments" && (
          <fieldset className="lg:col-span-4">
            <legend className="mb-1 text-xs text-[var(--dz-muted)]">
              Departments ({f.departments.length} picked) · matched by the
              branch in each student&apos;s roll number
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {(depts.data?.departments ?? []).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={f.departments.includes(d.id)}
                  onClick={() => pick("departments", d.id)}
                  className={`rounded-full border px-2.5 py-1 text-xs ${f.departments.includes(d.id) ? "border-[var(--dz-accent)] text-[var(--dz-text)]" : "border-[var(--dz-border)] text-[var(--dz-muted)]"}`}
                >
                  {d.code || d.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <Field label="Title" className="lg:col-span-4">
          <input
            required
            minLength={3}
            maxLength={120}
            value={f.title}
            onChange={(e) => setF({ ...f, title: e.target.value })}
            className={inputCls}
          />
        </Field>
        <Field label="Message" className="lg:col-span-4">
          <textarea
            required
            minLength={5}
            maxLength={4000}
            rows={4}
            value={f.body}
            onChange={(e) => setF({ ...f, body: e.target.value })}
            className={`${inputCls} h-auto py-2`}
          />
        </Field>
        <Field
          label="Publish at (IST)"
          hint="Empty = now"
          className="lg:col-span-2"
        >
          <input
            type="datetime-local"
            value={f.publish}
            onChange={(e) => setF({ ...f, publish: e.target.value })}
            className={inputCls}
          />
        </Field>
        <Field
          label="Expires (IST)"
          hint="Empty = stays until hidden"
          className="lg:col-span-2"
        >
          <input
            type="datetime-local"
            value={f.expires}
            onChange={(e) => setF({ ...f, expires: e.target.value })}
            className={inputCls}
          />
        </Field>
        {err && (
          <div className="lg:col-span-4">
            <Alert>{err}</Alert>
          </div>
        )}
        {ok && (
          <div className="lg:col-span-4">
            <Alert tone="ok">{ok}</Alert>
          </div>
        )}
        <div className="lg:col-span-4">
          <Button type="submit" disabled={busy === "new"}>
            <Megaphone className="size-4" aria-hidden />
            {busy === "new" ? "Posting…" : f.publish ? "Schedule" : "Post now"}
          </Button>
        </div>
      </form>

      <Section
        title="Announcements"
        action={
          <div role="group" aria-label="Show" className="flex gap-1">
            {(["college", "clubs"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={scope === s}
                onClick={() => setScope(s)}
                className={`h-8 rounded-md px-3 text-xs ${scope === s ? "bg-[var(--dz-surface-3)] text-[var(--dz-text)]" : "text-[var(--dz-muted)] hover:bg-[var(--dz-surface-1)]"}`}
              >
                {s === "college" ? "College-wide" : "From clubs"}
              </button>
            ))}
          </div>
        }
      >
        {api.error ? (
          <Alert>{api.error}</Alert>
        ) : !api.data ? (
          <Loading />
        ) : list.length === 0 ? (
          <p className="text-sm text-[var(--dz-muted)]">Nothing posted yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--dz-border)] rounded-xl border border-[var(--dz-border)]">
            {list.map((a) => {
              const s = state(a);
              return (
                <li
                  key={a.id}
                  className="flex flex-wrap items-start gap-3 px-4 py-3"
                  aria-busy={busy === a.id}
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-[var(--dz-text)]">
                      {a.title}
                      {a.kind !== "general" && (
                        <Pill tone={a.kind === "urgent" ? "err" : "info"}>
                          {KIND_LABEL[a.kind]}
                        </Pill>
                      )}
                      <Pill tone={s.tone}>{s.label}</Pill>
                    </p>
                    <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-[var(--dz-muted)]">
                      {a.body}
                    </p>
                    <p className="mt-1 text-xs text-[var(--dz-faint)]">
                      {a.club_id
                        ? `${a.club_name ?? "Club"}${a.event_name ? ` · ${a.event_name}` : ""}`
                        : `${AUDIENCE_LABEL[a.audience] ?? a.audience}${a.targets.clubs?.length ? ` (${a.targets.clubs.length})` : ""}${a.targets.departments?.length ? ` (${a.targets.departments.length})` : ""}`}
                      {" · "}
                      {when(a.publish_at ?? a.created_at)}
                      {a.expires_at ? ` · until ${when(a.expires_at)}` : ""}
                      {a.reads !== undefined ? ` · read by ${a.reads}` : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => toggle(a)}
                    disabled={busy === a.id}
                  >
                    {a.is_active ? (
                      <EyeOff className="size-4" aria-hidden />
                    ) : (
                      <Eye className="size-4" aria-hidden />
                    )}
                    {a.is_active ? "Hide" : "Show"}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}
