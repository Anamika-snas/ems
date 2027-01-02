"use client";

import type React from "react";
import { useState } from "react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ChevronDown,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  BLOCKS,
  BLOCK_TYPES,
  addBlock,
  canAdd,
  moveBlock,
  removeBlock,
  setArea,
  updateBlock,
  type Area,
  type Block,
  type BlockField,
} from "@/lib/clubs/page-settings";

const AREA_LABEL: Record<Area, string> = {
  main: "Main column",
  side: "Sidebar",
};

/**
 * Where each block goes: two lists (main column, sidebar). Dragging happens
 * in the live preview (ClubPageView edit mode); here the arrows reorder and
 * ⇆ sends a block to the other list. "Add block" opens the catalogue for
 * that list. Custom blocks open to edit their fields.
 */
export function ClubBlockBuilder({
  blocks,
  onChange,
  disabled,
  uploadImage,
  openId,
  setOpenId,
}: {
  blocks: Block[];
  onChange: (b: Block[]) => void;
  disabled: boolean;
  uploadImage: (f: File) => Promise<string>;
  /** Which block's fields are open (shared with the preview's Edit). */
  openId: string | null;
  setOpenId: (id: string | null) => void;
}) {
  const [picker, setPicker] = useState<Area | null>(null);

  return (
    <div className="flex flex-col gap-4">
      {(["main", "side"] as const).map((area) => {
        const list = blocks.filter((b) => b.area === area);
        return (
          <div key={area}>
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
              {AREA_LABEL[area]}
            </p>
            {list.length === 0 && (
              <p className="rounded-md border border-dashed border-neutral-300 dark:border-neutral-700 p-3 text-center text-xs text-neutral-600 dark:text-neutral-500">
                Empty. Add a block or move one here.
              </p>
            )}
            <ul className="flex flex-col gap-1.5">
              {list.map((b, i) => (
                <BlockRow
                  key={b.id}
                  block={b}
                  first={i === 0}
                  last={i === list.length - 1}
                  open={openId === b.id}
                  disabled={disabled}
                  onToggleOpen={() => setOpenId(openId === b.id ? null : b.id)}
                  onChange={(patch) =>
                    onChange(updateBlock(blocks, b.id, patch))
                  }
                  onMove={(d) => onChange(moveBlock(blocks, b.id, d))}
                  onSwapArea={() =>
                    onChange(
                      setArea(blocks, b.id, area === "main" ? "side" : "main")
                    )
                  }
                  onRemove={() => onChange(removeBlock(blocks, b.id))}
                  uploadImage={uploadImage}
                />
              ))}
            </ul>

            <Button
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => setPicker((p) => (p === area ? null : area))}
              aria-expanded={picker === area}
              className="mt-2 w-full border-dashed border-neutral-300 dark:border-neutral-600"
            >
              <Plus className="mr-1 size-4" />
              Add block to {AREA_LABEL[area].toLowerCase()}
            </Button>
            {picker === area && (
              <ul className="mt-2 grid grid-cols-2 gap-2">
                {BLOCK_TYPES.map((t) => {
                  const ok = canAdd(blocks, t);
                  return (
                    <li key={t}>
                      <button
                        type="button"
                        disabled={!ok}
                        onClick={() => {
                          const next = addBlock(blocks, t, area);
                          onChange(next);
                          setPicker(null);
                          if (BLOCKS[t].fields.length)
                            setOpenId(next[next.length - 1].id);
                        }}
                        className="h-full w-full rounded-lg border border-neutral-300 dark:border-neutral-700 p-2.5 text-left transition-colors hover:border-neutral-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <span className="block text-sm font-medium">
                          {BLOCKS[t].label}
                        </span>
                        <span className="block text-xs text-neutral-600 dark:text-neutral-400">
                          {ok ? BLOCKS[t].hint : "Already on the page"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

function summary(b: Block) {
  const f = BLOCKS[b.type].fields as readonly BlockField[];
  if (!f.length) return BLOCKS[b.type].hint;
  const first = f.map((x) => b.data[x.key]).find(Boolean);
  return first ? first.slice(0, 40) : "Empty: click to fill in";
}

function BlockRow({
  block: b,
  first,
  last,
  open,
  disabled,
  onToggleOpen,
  onChange,
  onMove,
  onSwapArea,
  onRemove,
  uploadImage,
}: {
  block: Block;
  first: boolean;
  last: boolean;
  open: boolean;
  disabled: boolean;
  onToggleOpen: () => void;
  onChange: (patch: Partial<Block>) => void;
  onMove: (d: -1 | 1) => void;
  onSwapArea: () => void;
  onRemove: () => void;
  uploadImage: (f: File) => Promise<string>;
}) {
  const fields = BLOCKS[b.type].fields as readonly BlockField[];
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  return (
    <li
      id={`blk-row-${b.id}`}
      className={`rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm ${b.visible ? "" : "opacity-60"}`}
    >
      <div className="flex items-center gap-1 py-1 pl-3 pr-1.5 max-[379px]:flex-wrap max-[379px]:justify-end">
        <button
          type="button"
          onClick={fields.length ? onToggleOpen : undefined}
          className={`min-w-0 flex-1 text-left max-[379px]:basis-full ${fields.length ? "" : "cursor-default"}`}
          aria-expanded={fields.length ? open : undefined}
        >
          <span className="flex items-center gap-1 font-medium">
            {BLOCKS[b.type].label}
            {fields.length > 0 && (
              <ChevronDown
                className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
              />
            )}
          </span>
          <span className="block truncate text-xs text-neutral-600 dark:text-neutral-400">
            {summary(b)}
          </span>
        </button>
        <IconBtn
          label={b.visible ? "Hide" : "Show"}
          disabled={disabled}
          onClick={() => onChange({ visible: !b.visible })}
        >
          {b.visible ? (
            <Eye className="size-4" />
          ) : (
            <EyeOff className="size-4" />
          )}
        </IconBtn>
        <IconBtn
          label="Move up"
          disabled={disabled || first}
          onClick={() => onMove(-1)}
        >
          <ArrowUp className="size-4" />
        </IconBtn>
        <IconBtn
          label="Move down"
          disabled={disabled || last}
          onClick={() => onMove(1)}
        >
          <ArrowDown className="size-4" />
        </IconBtn>
        <IconBtn
          label={b.area === "main" ? "Move to sidebar" : "Move to main column"}
          disabled={disabled}
          onClick={onSwapArea}
        >
          <ArrowLeftRight className="size-4" />
        </IconBtn>
        <IconBtn
          label="Remove block"
          danger
          disabled={disabled}
          onClick={onRemove}
        >
          <Trash2 className="size-4" />
        </IconBtn>
      </div>

      {open && fields.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-neutral-300 dark:border-neutral-700 p-3">
          {fields.map((f) => {
            const id = `blk-${b.id}-${f.key}`;
            const set = (v: string) =>
              onChange({ data: { ...b.data, [f.key]: v.slice(0, f.max) } });
            return (
              <div key={f.key}>
                <label
                  htmlFor={id}
                  className="text-xs text-neutral-600 dark:text-neutral-400"
                >
                  {f.label}
                </label>
                {f.kind === "textarea" ? (
                  <Textarea
                    id={id}
                    rows={4}
                    value={b.data[f.key] ?? ""}
                    maxLength={f.max}
                    disabled={disabled}
                    onChange={(e) => set(e.target.value)}
                    className="mt-1 border-neutral-300 dark:border-neutral-600"
                  />
                ) : f.kind === "image" ? (
                  <div className="mt-1 flex items-center gap-2">
                    {b.data[f.key] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={b.data[f.key]}
                        alt=""
                        className="size-14 rounded-md object-cover"
                      />
                    )}
                    <FilePick
                      label={b.data[f.key] ? "Change image" : "Upload image"}
                      busy={busy}
                      disabled={disabled || busy}
                      onFiles={async ([file]) => {
                        if (!file) return;
                        setErr(null);
                        setBusy(true);
                        try {
                          set(await uploadImage(file));
                        } catch (e) {
                          setErr(
                            e instanceof Error ? e.message : "Upload failed."
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                    />
                  </div>
                ) : (
                  <Input
                    id={id}
                    value={b.data[f.key] ?? ""}
                    maxLength={f.max}
                    placeholder={f.placeholder}
                    disabled={disabled}
                    onChange={(e) => set(e.target.value)}
                    className="mt-1 h-9 border-neutral-300 dark:border-neutral-600"
                  />
                )}
              </div>
            );
          })}
          {err && (
            <p className="text-xs text-red-700 dark:text-red-400">{err}</p>
          )}
        </div>
      )}
    </li>
  );
}

export function FilePick({
  label,
  busy,
  disabled,
  multiple,
  onFiles,
}: {
  label: string;
  busy: boolean;
  disabled: boolean;
  multiple?: boolean;
  onFiles: (f: File[]) => void;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      asChild
      className={`border-neutral-300 dark:border-neutral-600 ${disabled ? "pointer-events-none opacity-50" : "cursor-pointer"}`}
    >
      <label>
        {busy ? (
          <Loader2 className="mr-2 size-4 animate-spin" />
        ) : (
          <ImagePlus className="mr-2 size-4" />
        )}
        {busy ? "Uploading…" : label}
        <input
          type="file"
          accept="image/*"
          multiple={multiple}
          className="sr-only"
          disabled={disabled}
          onChange={(e) => {
            // Copy first: clearing the input empties its FileList.
            onFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </label>
    </Button>
  );
}

export function IconBtn({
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
      className={`grid size-8 shrink-0 place-items-center rounded-md transition-colors disabled:opacity-30 max-md:h-11 max-md:w-9 ${danger ? "text-red-700 dark:text-red-400 hover:bg-red-500/15" : "text-neutral-700 dark:text-neutral-300 hover:bg-black/10 dark:hover:bg-white/10"}`}
    >
      {children}
    </button>
  );
}
