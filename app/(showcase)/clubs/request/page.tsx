"use client";

import type React from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { RoleGate } from "@/components/discover/RoleGate";
import { CLUB_CATEGORIES } from "@/lib/clubs/page-settings";

type Req = {
  id: string;
  name: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  review_note: string | null;
  created_at: string;
};

const STATUS = {
  pending: "Waiting for the college",
  approved: "Approved",
  rejected: "Not approved",
  withdrawn: "Withdrawn",
};

/** Students and faculty ask the college to start a new club. */
export default function ClubRequestPage() {
  return (
    <RoleGate allow={["student", "faculty"]}>
      <RequestForm />
    </RoleGate>
  );
}

function RequestForm() {
  const [mine, setMine] = useState<Req[] | null>(null);
  const [available, setAvailable] = useState(true);
  const [listFailed, setListFailed] = useState(false);
  const [f, setF] = useState({
    name: "",
    category: "Technical",
    description: "",
    objectives: "",
    proposed_faculty: "",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = () =>
    fetch("/api/club-requests", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load"))))
      .then((j) => {
        setListFailed(false);
        setAvailable(j?.data?.available !== false);
        setMine(j?.data?.requests ?? []);
      })
      .catch(() => setListFailed(true));
  useEffect(() => {
    void load();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/club-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(f),
    }).catch(() => null);
    const j = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok)
      return setMsg({
        ok: false,
        text: j?.error ?? "Could not send the request.",
      });
    setMsg({
      ok: true,
      text: "Request sent. The college admin will review it.",
    });
    setF({
      ...f,
      name: "",
      description: "",
      objectives: "",
      proposed_faculty: "",
    });
    void load();
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div>
        <Link
          href="/clubs"
          className="text-sm text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
        >
          ← All clubs
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-[-0.02em]">
          Start a club
        </h1>
        <p className="mt-1 text-sm text-[var(--dz-muted)]">
          Tell the college what the club is about. If approved, the admin sets
          up the club and its login.
        </p>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          {!available ? (
            <p className="dz-panel rounded-xl p-4 text-sm text-[var(--dz-muted)]">
              Club requests are not open yet.
            </p>
          ) : (
            <form
              onSubmit={submit}
              className="dz-panel grid gap-4 rounded-2xl p-5"
            >
              <label className="grid gap-1 text-sm">
                <span className="text-[var(--dz-muted)]">Club name</span>
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={f.name}
                  onChange={(e) => setF({ ...f, name: e.target.value })}
                  className="dz-input px-3"
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-[var(--dz-muted)]">Category</span>
                <select
                  value={f.category}
                  onChange={(e) => setF({ ...f, category: e.target.value })}
                  className="dz-input px-2"
                >
                  {CLUB_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-[var(--dz-muted)]">
                  What will the club do? (20+ characters)
                </span>
                <textarea
                  required
                  minLength={20}
                  maxLength={4000}
                  rows={5}
                  value={f.description}
                  onChange={(e) => setF({ ...f, description: e.target.value })}
                  className="dz-input h-auto px-3 py-2"
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-[var(--dz-muted)]">
                  Objectives (optional)
                </span>
                <textarea
                  maxLength={2000}
                  rows={3}
                  value={f.objectives}
                  onChange={(e) => setF({ ...f, objectives: e.target.value })}
                  className="dz-input h-auto px-3 py-2"
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-[var(--dz-muted)]">
                  Faculty who could coordinate (optional)
                </span>
                <input
                  maxLength={120}
                  value={f.proposed_faculty}
                  onChange={(e) =>
                    setF({ ...f, proposed_faculty: e.target.value })
                  }
                  className="dz-input px-3"
                />
              </label>
              {msg && (
                <p
                  role={msg.ok ? "status" : "alert"}
                  className={`text-sm ${msg.ok ? "text-[var(--dz-ok)]" : "text-[var(--dz-err)]"}`}
                >
                  {msg.text}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="dz-btn dz-btn--primary w-fit"
              >
                {busy ? "Sending…" : "Send request"}
              </button>
            </form>
          )}
        </div>
        <aside className="flex min-w-0 flex-col gap-4">
          <section className="dz-panel rounded-2xl p-5">
            <h2 className="text-sm font-semibold">What happens next</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-4 text-sm text-[var(--dz-muted)]">
              <li>You send the request.</li>
              <li>The college reviews it.</li>
              <li>If approved, the admin sets up the club and its login.</li>
            </ol>
          </section>
          {listFailed && (
            <p role="alert" className="text-sm text-[var(--dz-err)]">
              Your earlier requests didn&apos;t load. Reload the page to see
              them.
            </p>
          )}
          {mine && mine.length > 0 && (
            <section className="dz-panel rounded-2xl p-5">
              <h2 className="mb-2 text-sm font-semibold">Your requests</h2>
              <ul className="divide-y divide-[var(--dz-border)]">
                {mine.map((r) => (
                  <li key={r.id} className="py-3 text-sm">
                    <p className="font-medium">{r.name}</p>
                    <p className="text-xs text-[var(--dz-muted)]">
                      {STATUS[r.status]} ·{" "}
                      {new Date(r.created_at).toLocaleDateString("en-IN")}
                      {r.review_note ? ` · ${r.review_note}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
