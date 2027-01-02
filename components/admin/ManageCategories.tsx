"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminCategory } from "@/types/api";
import { useSessionState } from "@/lib/session-state";

async function call(url: string, method: string, body: unknown) {
  const r = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error ?? "Couldn't save.");
  return j.data;
}

/** Admin: event categories clubs pick from. Add, rename, reorder, hide. */
export function ManageCategories() {
  const [list, setList] = useSessionState<AdminCategory[] | null>(
    "admin:categories",
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<{
    slug: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/admin/categories", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j?.error ?? "Couldn't load categories.");
        setList(j.data.categories);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [setList]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setBusy(null);
    }
  };

  const patch = (c: AdminCategory, change: Partial<AdminCategory>) =>
    run(c.slug, async () => {
      const { category } = await call(
        `/api/admin/categories/${c.slug}`,
        "PATCH",
        change
      );
      setList((l) =>
        (l ?? []).map((x) => (x.slug === c.slug ? { ...x, ...category } : x))
      );
    });

  const add = () =>
    run("new", async () => {
      const top = Math.max(0, ...(list ?? []).map((c) => c.sort_order));
      const { category } = await call("/api/admin/categories", "POST", {
        label: label.trim(),
        sort_order: Math.min(999, top + 10),
      });
      setList((l) => [...(l ?? []), category]);
      setLabel("");
    });

  // Swap sort_order with the neighbour; two small PATCHes.
  const move = (i: number, dir: -1 | 1) => {
    const rows = list ?? [];
    const a = rows[i];
    const b = rows[i + dir];
    if (!a || !b) return;
    const ao =
      a.sort_order === b.sort_order ? a.sort_order + dir : b.sort_order;
    const bo = a.sort_order;
    return run(a.slug, async () => {
      await call(`/api/admin/categories/${a.slug}`, "PATCH", {
        sort_order: Math.max(0, ao),
      });
      await call(`/api/admin/categories/${b.slug}`, "PATCH", {
        sort_order: bo,
      });
      setList((l) =>
        (l ?? [])
          .map((x) =>
            x.slug === a.slug
              ? { ...x, sort_order: Math.max(0, ao) }
              : x.slug === b.slug
                ? { ...x, sort_order: bo }
                : x
          )
          .sort((x, y) => x.sort_order - y.sort_order)
      );
    });
  };

  if (!list && !error)
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--dz-muted)]">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
      </p>
    );

  return (
    <div className="grid gap-4">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (label.trim().length >= 2) void add();
        }}
      >
        <Input
          aria-label="New category name"
          placeholder="New category, e.g. Quiz"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={60}
          className="max-w-xs"
        />
        <Button
          type="submit"
          disabled={busy === "new" || label.trim().length < 2}
        >
          <Plus className="size-4" aria-hidden /> Add
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-[var(--dz-err)]">
          {error}
        </p>
      )}
      <ul className="divide-y divide-[var(--dz-border)] rounded-lg border border-[var(--dz-border)]">
        {(list ?? []).map((c, i) => (
          <li
            key={c.slug}
            className="flex flex-wrap items-center gap-3 p-3 text-sm max-sm:gap-x-1 max-sm:gap-y-1.5"
          >
            <div className="flex gap-1 max-sm:order-2">
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Move ${c.label} up`}
                disabled={i === 0 || !!busy}
                onClick={() => move(i, -1)}
              >
                <ArrowUp className="size-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Move ${c.label} down`}
                disabled={i === (list ?? []).length - 1 || !!busy}
                onClick={() => move(i, 1)}
              >
                <ArrowDown className="size-4" />
              </Button>
            </div>
            {editing?.slug === c.slug ? (
              <form
                className="flex min-w-0 flex-1 gap-2 max-sm:basis-full"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (editing.label.trim().length < 2) return;
                  void patch(c, { label: editing.label.trim() }).then(() =>
                    setEditing(null)
                  );
                }}
              >
                <Input
                  autoFocus
                  aria-label="Category name"
                  value={editing.label}
                  maxLength={60}
                  onChange={(e) =>
                    setEditing({ slug: c.slug, label: e.target.value })
                  }
                />
                <Button type="submit" size="sm" disabled={busy === c.slug}>
                  Save
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </Button>
              </form>
            ) : (
              <div className="min-w-0 flex-1 max-sm:basis-full">
                <span
                  className={
                    c.is_active
                      ? "font-medium"
                      : "font-medium text-[var(--dz-faint)] line-through"
                  }
                >
                  {c.label}
                </span>
                <span className="ml-2 font-mono text-xs text-[var(--dz-faint)]">
                  {c.slug}
                </span>
                <span className="ml-2 text-xs text-[var(--dz-muted)]">
                  {c.events} event{c.events === 1 ? "" : "s"}
                </span>
              </div>
            )}
            {editing?.slug !== c.slug && (
              <div className="flex gap-2 max-sm:order-2 max-sm:ml-auto">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditing({ slug: c.slug, label: c.label })}
                >
                  Rename
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy === c.slug}
                  onClick={() => patch(c, { is_active: !c.is_active })}
                >
                  {c.is_active ? "Hide" : "Show"}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-[var(--dz-muted)]">
        Hidden categories stay on old events. Clubs just can&apos;t pick them
        for new ones.
      </p>
    </div>
  );
}
