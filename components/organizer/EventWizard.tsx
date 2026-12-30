"use client";

import type React from "react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  Loader2,
  Plus,
  Save,
  Send,
  Trash2,
  X,
} from "lucide-react";
import logger from "@/lib/logger";
import { db } from "@/lib/data/client";
import { supabase } from "@/lib/supabase/browserClient";
import { BRANCH_OPTIONS } from "@/lib/college/roll";
import { useCategories } from "@/components/events/useCategories";
import { CategoryBadge } from "@/components/events/CategoryBadge";
import { StageBadge } from "@/components/events/StageBadge";
import { formatINR } from "@/components/organizer/format";
import { submitProblems } from "@/lib/events/submit-check";
import { eventStage } from "@/lib/events/lifecycle";
import {
  customColorsOf,
  resolveSky,
  skyThemeOf,
  withSkyTheme,
} from "@/lib/events/sky-themes";
import { PosterSlots } from "@/components/organizer/PosterSlots";
import { SkyPreview } from "@/components/organizer/SkyPreview";
import { SkyThemePicker } from "@/components/organizer/SkyThemePicker";
import {
  cardBanner,
  type PosterShape,
  type PosterSlot,
} from "@/lib/events/posters";
import {
  checkPosterFile,
  removePoster,
  uploadPoster,
} from "@/lib/events/poster-upload";
import {
  clearSessionState,
  readSessionState,
  useSessionState,
  writeSessionState,
} from "@/lib/session-state";

type Dept = { id: string; code: string; name: string };
type Faq = { q: string; a: string };

/** Every field the form edits, as strings / lists for the inputs. */
type Form = {
  name: string;
  description: string;
  category: string;
  event_scope: "" | "intra_college" | "inter_college" | "open";
  organising_department_id: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  target_department_ids: string[];
  eligible_years: number[];
  eligible_branches: string[];
  reg_opens: string;
  reg_closes: string;
  start_date: string;
  start_time: string;
  end_date: string;
  end_time: string;
  event_mode: "in_person" | "online" | "hybrid";
  venue: string;
  meeting_link: string;
  participation: "individual" | "team" | "both";
  team_min: string;
  team_max: string;
  max_participants: string;
  registration_fee: string;
  payment_instructions: string;
  rules: string[];
  guidelines: string[];
  required_materials: string;
  prizes: string;
  judging_criteria: string;
  additional_instructions: string;
  faqs: Faq[];
};

type EventRow = Record<string, unknown> & { id: string; status?: string };

/** The form as it was left, so switching pages doesn't lose typed text. */
type Kept = {
  row: EventRow | null;
  form: Form;
  step: StepId;
  dirty: boolean;
  /** Posters picked but not uploaded yet. */
  waiting: Waiting;
  sky: string | null;
  skyColors: string[];
  skyTouched: boolean;
};
const keptKey = (id: string | null) => `event-form:${id ?? "new"}`;

const EMPTY: Form = {
  name: "",
  description: "",
  category: "",
  event_scope: "intra_college",
  organising_department_id: "",
  contact_name: "",
  contact_email: "",
  contact_phone: "",
  target_department_ids: [],
  eligible_years: [],
  eligible_branches: [],
  reg_opens: "",
  reg_closes: "",
  start_date: "",
  start_time: "10:00",
  end_date: "",
  end_time: "17:00",
  event_mode: "in_person",
  venue: "",
  meeting_link: "",
  participation: "individual",
  team_min: "",
  team_max: "",
  max_participants: "",
  registration_fee: "0",
  payment_instructions: "",
  rules: [""],
  guidelines: [""],
  required_materials: "",
  prizes: "",
  judging_criteria: "",
  additional_instructions: "",
  faqs: [],
};

const STEPS = [
  { id: "basics", label: "Basic details" },
  { id: "eligibility", label: "Departments & eligibility" },
  { id: "schedule", label: "Date & venue" },
  { id: "registration", label: "Registration" },
  { id: "rules", label: "Rules & info" },
  { id: "review", label: "Review & submit" },
] as const;
type StepId = (typeof STEPS)[number]["id"];

const SCOPES = [
  { v: "intra_college", l: "Intra-college (MLRIT students)" },
  { v: "inter_college", l: "Inter-college (other colleges too)" },
  { v: "open", l: "Open to all" },
] as const;

const pad = (n: number) => String(n).padStart(2, "0");
const localDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const localDT = (iso: unknown) => {
  if (typeof iso !== "string" || !iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${localDate(d)}T${localTime(d)}`;
};
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);
const lines = (v: unknown) =>
  typeof v === "string" && v.trim() ? v.split(/\n+/).filter(Boolean) : [""];
const toInt = (s: string) => {
  const n = parseInt(s, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? String(v) : "";

function fromRow(e: EventRow): Form {
  const start =
    typeof e.start_datetime === "string" ? new Date(e.start_datetime) : null;
  const end =
    typeof e.end_datetime === "string" ? new Date(e.end_datetime) : null;
  const p = e.participation;
  return {
    ...EMPTY,
    name: str(e.name),
    description: str(e.description),
    category: str(e.category),
    event_scope: (str(e.event_scope) as Form["event_scope"]) || "intra_college",
    organising_department_id: str(e.organising_department_id),
    contact_name: str(e.contact_name),
    contact_email: str(e.contact_email),
    contact_phone: str(e.contact_phone),
    target_department_ids: (e.target_department_ids as string[]) ?? [],
    eligible_years: (e.eligible_years as number[]) ?? [],
    eligible_branches: (e.eligible_branches as string[]) ?? [],
    reg_opens: localDT(e.registration_opens_at),
    reg_closes: localDT(e.registration_closes_at),
    start_date: start ? localDate(start) : "",
    start_time: start ? localTime(start) : EMPTY.start_time,
    end_date: end ? localDate(end) : "",
    end_time: end ? localTime(end) : EMPTY.end_time,
    event_mode:
      e.event_mode === "online" || e.event_mode === "hybrid"
        ? e.event_mode
        : "in_person",
    venue: str(e.venue),
    meeting_link: str(e.meeting_link),
    participation: p === "team" || p === "both" ? p : "individual",
    team_min: num(e.team_min),
    team_max: num(e.team_max),
    max_participants: num(e.max_participants),
    registration_fee: String(Number(e.registration_fee) || 0),
    payment_instructions: str(e.payment_instructions),
    rules: lines(e.rules),
    guidelines: lines(e.guidelines),
    required_materials: str(e.required_materials),
    prizes: str(e.prizes),
    judging_criteria: str(e.judging_criteria),
    additional_instructions: str(e.additional_instructions),
    faqs: Array.isArray(e.faqs) ? (e.faqs as Faq[]) : [],
  };
}

/** Form → event columns. club_id / status are set by the server. */
function toRow(f: Form) {
  const at = (d: string, t: string) =>
    d ? new Date(`${d}T${t || "00:00"}`).toISOString() : null;
  const fee = Math.max(Math.round(Number(f.registration_fee) || 0), 0);
  const teams = f.participation !== "individual";
  const clean = (l: string[]) =>
    l
      .map((x) => x.trim())
      .filter(Boolean)
      .join("\n") || null;
  return {
    name: f.name.trim(),
    description: f.description.trim() || null,
    category: f.category || null,
    event_scope: f.event_scope || null,
    organising_department_id: f.organising_department_id || null,
    contact_name: f.contact_name.trim() || null,
    contact_email: f.contact_email.trim() || null,
    contact_phone: f.contact_phone.trim() || null,
    target_department_ids: f.target_department_ids,
    eligible_years: f.eligible_years,
    eligible_branches: f.eligible_branches,
    registration_opens_at: toIso(f.reg_opens),
    registration_closes_at: toIso(f.reg_closes),
    start_datetime: at(f.start_date, f.start_time),
    end_datetime: at(f.end_date || f.start_date, f.end_time),
    event_mode: f.event_mode,
    venue: f.venue.trim() || null,
    meeting_link:
      f.event_mode === "in_person" ? null : f.meeting_link.trim() || null,
    participation: f.participation,
    team_min: teams ? toInt(f.team_min) : null,
    team_max: teams ? toInt(f.team_max) : null,
    max_participants: toInt(f.max_participants),
    registration_fee: fee,
    event_type: fee > 0 ? "paid" : "free",
    currency: "INR",
    payment_instructions:
      fee > 0 ? f.payment_instructions.trim() || null : null,
    rules: clean(f.rules),
    guidelines: clean(f.guidelines),
    required_materials: f.required_materials.trim() || null,
    prizes: f.prizes.trim() || null,
    judging_criteria: f.judging_criteria.trim() || null,
    additional_instructions: f.additional_instructions.trim() || null,
    faqs: f.faqs
      .map((x) => ({ q: x.q.trim(), a: x.a.trim() }))
      .filter((x) => x.q && x.a),
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+]?[\d\s-]{10,15}$/;
const URL_RE = /^https?:\/\/\S+\.\S+/;

/** Problems per step: field → message. */
function stepErrors(step: StepId, f: Form): Record<string, string> {
  const e: Record<string, string> = {};
  if (step === "basics") {
    if (f.name.trim().length < 3) e.name = "Give the event a name.";
    if (f.description.trim().length < 20)
      e.description = "Describe the event (at least 20 characters).";
    if (!f.category) e.category = "Pick a category.";
    if (!f.organising_department_id)
      e.organising_department_id = "Pick the organising department.";
    if (!f.contact_name.trim()) e.contact_name = "Who is the coordinator?";
    if (f.contact_email && !EMAIL_RE.test(f.contact_email.trim()))
      e.contact_email = "Enter a valid email.";
    if (f.contact_phone && !PHONE_RE.test(f.contact_phone.trim()))
      e.contact_phone = "Enter a 10-digit phone number.";
    if (!f.contact_email.trim() && !f.contact_phone.trim())
      e.contact_email = "Add a contact email or phone.";
  }
  if (step === "schedule") {
    if (!f.start_date) e.start_date = "Pick the start date.";
    const start = f.start_date
      ? new Date(`${f.start_date}T${f.start_time}`)
      : null;
    const end = new Date(`${f.end_date || f.start_date}T${f.end_time}`);
    if (start && end <= start)
      e.end_time = "The event must end after it starts.";
    if (start && start.getTime() < Date.now() - 60_000)
      e.start_date = "The start is in the past.";
    if (f.reg_opens && f.reg_closes && f.reg_closes <= f.reg_opens)
      e.reg_closes = "Registration must close after it opens.";
    if (start && f.reg_closes && new Date(f.reg_closes) > start)
      e.reg_closes = "Registration must close before the event starts.";
    if (start && f.reg_opens && new Date(f.reg_opens) >= start)
      e.reg_opens = "Registration must open before the event starts.";
    if (f.event_mode !== "online" && !f.venue.trim())
      e.venue = "Where is it held?";
    if (f.event_mode !== "in_person") {
      if (!f.meeting_link.trim()) e.meeting_link = "Add the meeting link.";
      else if (!URL_RE.test(f.meeting_link.trim()))
        e.meeting_link = "Use a full link, like https://meet.google.com/…";
    }
  }
  if (step === "registration") {
    if (f.participation !== "individual") {
      const lo = toInt(f.team_min);
      const hi = toInt(f.team_max);
      if (!lo) e.team_min = "Set the minimum team size.";
      if (!hi) e.team_max = "Set the maximum team size.";
      else if (lo && hi < lo) e.team_max = "Max must be at least the min.";
      else if (hi && hi > 20) e.team_max = "Teams can have up to 20 members.";
    }
    if (f.max_participants && !toInt(f.max_participants))
      e.max_participants = "Use a whole number, or leave it empty.";
    const fee = Number(f.registration_fee);
    if (!Number.isFinite(fee) || fee < 0 || !Number.isInteger(fee))
      e.registration_fee = "Enter the fee in whole rupees (0 = free).";
    if (fee > 0 && !f.payment_instructions.trim())
      e.payment_instructions = "Tell students how to pay.";
  }
  return e;
}

type Waiting = Partial<
  Record<PosterShape, { slot: PosterSlot; file: File; url: string }>
>;

/**
 * Club event form in steps: details → eligibility → date & venue →
 * registration → rules → review. Saves as a draft at any time; "Submit"
 * sends it to the admin (it then waits in Pending approval). The organising
 * club is always the signed-in club (the server enforces it too).
 */
export function EventWizard({ eventId }: { eventId?: string }) {
  const router = useRouter();
  const { data: session } = useSession();
  const clubId = session?.user?.id ?? null;
  const uid = useId();
  const fid = (k: string) => `${uid}-${k}`;
  const categories = useCategories();

  const [id, setId] = useState<string | null>(eventId ?? null);
  const [kept] = useState(() =>
    readSessionState<Kept>(keptKey(eventId ?? null))
  );
  const [row, setRow] = useState<EventRow | null>(kept?.row ?? null);
  const [form, setForm] = useState<Form>(kept?.form ?? EMPTY);
  const [loading, setLoading] = useState(!!eventId && !kept);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<StepId>(kept?.step ?? "basics");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<null | "save" | "submit" | "upload">(null);
  const [note, setNote] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null
  );
  const [problems, setProblems] = useState<string[]>([]);
  const [preview, setPreview] = useState(false);
  const [dirty, setDirty] = useState(kept?.dirty ?? false);
  const unsaved = useRef(dirty);
  const [departments, setDepartments] = useSessionState<Dept[]>(
    "departments",
    []
  );
  const [clubName, setClubName] = useSessionState<string>(
    clubId && `club-name:${clubId}`,
    ""
  );
  // Which poster slot is uploading, and why the last file was turned down.
  const [posterBusy, setPosterBusy] = useState<PosterShape | null>(null);
  const [posterProblem, setPosterProblem] = useState<{
    shape: PosterShape;
    text: string;
  } | null>(null);
  // Posters picked but not uploaded yet, with a local preview. The ref is for
  // reading the latest ones inside a save.
  const [waiting, setWaiting] = useState<Waiting>(kept?.waiting ?? {});
  const waitingRef = useRef<Waiting>(waiting);
  const keepWaiting = useCallback((next: Waiting) => {
    for (const [shape, p] of Object.entries(waitingRef.current))
      if (next[shape as PosterShape]?.url !== p.url) URL.revokeObjectURL(p.url);
    waitingRef.current = next;
    setWaiting(next);
  }, []);
  // The club's colour pick for the event page (a key from sky-themes, or
  // "custom" with its own three colours), and whether it changed since the
  // last save: an unchanged pick is not written.
  const [sky, setSky] = useState<string | null>(kept?.sky ?? null);
  const [skyColors, setSkyColors] = useState<string[]>(
    () => kept?.skyColors ?? customColorsOf(null)
  );
  const [skyTouched, setSkyTouched] = useState(kept?.skyTouched ?? false);
  // Counts the club's colour picks, so a save can tell whether a newer pick
  // arrived while it was in flight (that one is still unsaved).
  const skyPicks = useRef(0);
  const pickedSky = () => {
    skyPicks.current += 1;
    setSkyTouched(true);
    setDirty(true);
  };

  useEffect(() => {
    supabase
      .from("departments")
      .select("id, code, name")
      .order("code")
      .then(({ data }) => data && setDepartments(data as Dept[]));
  }, [setDepartments]);

  // Remember the form for this visit (memory only, see lib/session-state).
  useEffect(() => {
    unsaved.current = dirty;
    if (loading) return;
    writeSessionState(keptKey(id), {
      row,
      form,
      step,
      dirty,
      waiting,
      sky,
      skyColors,
      skyTouched,
    } satisfies Kept);
    // Saved as a draft: "Create" starts empty again next time.
    if (id && !eventId) clearSessionState(keptKey(null));
  }, [
    eventId,
    id,
    loading,
    row,
    form,
    step,
    dirty,
    waiting,
    sky,
    skyColors,
    skyTouched,
  ]);

  useEffect(() => {
    if (!clubId) return;
    supabase
      .from("clubs")
      .select("name")
      .eq("id", clubId)
      .maybeSingle()
      .then(({ data }) => data?.name && setClubName(data.name as string));
  }, [clubId, setClubName]);

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    db.from("events")
      .select("*")
      .eq("id", eventId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        setLoading(false);
        if (error && kept) return; // keep the form that is already open
        if (error || !data) {
          setLoadError(
            error
              ? "Couldn't load this event."
              : "Event not found, or not your club's."
          );
          return;
        }
        const r = data as EventRow;
        setRow(r);
        if (unsaved.current) return; // don't overwrite typed changes
        setForm(fromRow(r));
        setSky(skyThemeOf(r.theme_colors)?.key ?? null);
        setSkyColors(customColorsOf(r.theme_colors));
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, kept]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set =
    <K extends keyof Form>(k: K) =>
    (v: Form[K]) => {
      setForm((f) => ({ ...f, [k]: v }));
      setDirty(true);
      setErrors((e) => {
        if (!e[k as string]) return e;
        const n = { ...e };
        delete n[k as string];
        return n;
      });
    };

  const stage = row ? eventStage(row) : "draft";
  const locked =
    row?.status === "under_review" || row?.status === "pending_approval";
  const stepIndex = STEPS.findIndex((s) => s.id === step);

  /**
   * Uploads the posters picked so far. One that fails stays picked, with the
   * reason under it, and is tried again on the next save.
   */
  const uploadWaiting = useCallback(
    async (target: string, current: Record<string, string> | null) => {
      let banners = current;
      if (Object.keys(waitingRef.current).length) setPosterProblem(null);
      try {
        for (const { slot, file } of Object.values(waitingRef.current)) {
          setPosterBusy(slot.shape);
          try {
            banners = await uploadPoster({
              eventId: target,
              slot,
              file,
              current: banners,
            });
          } catch (e) {
            const text = e instanceof Error ? e.message : "Upload failed.";
            setPosterProblem({ shape: slot.shape, text });
            setNote({
              kind: "err",
              text: `${slot.title} didn't upload: ${text}`,
            });
            return false;
          }
          const saved = banners;
          setRow((r) => (r ? { ...r, banners: saved } : r));
          const rest = { ...waitingRef.current };
          delete rest[slot.shape];
          keepWaiting(rest);
        }
        return true;
      } finally {
        setPosterBusy(null);
      }
    },
    [keepWaiting]
  );

  const save = useCallback(
    async (quiet = false): Promise<string | null> => {
      if (!form.name.trim()) {
        setStep("basics");
        setErrors({ name: "Give the event a name first." });
        return null;
      }
      // events.start_datetime is NOT NULL, so a draft can't exist without a
      // start date. Say so instead of surfacing a raw "Database error".
      if (!form.start_date) {
        setErrors((e) => ({ ...e, start_date: "Pick the start date." }));
        setNote({
          kind: "err",
          text: "Set the start date under “Date & venue” to save a draft.",
        });
        if (!quiet) setStep("schedule");
        return null;
      }
      setBusy("save");
      setNote(null);
      const picksAtStart = skyPicks.current;
      let savedId = id;
      let banners = (row?.banners ?? null) as Record<string, string> | null;
      try {
        const values: Record<string, unknown> = toRow(form);
        const colours = skyTouched
          ? withSkyTheme(row?.theme_colors, sky, skyColors)
          : undefined;
        if (skyTouched) values.theme_colors = colours;
        if (id) {
          const { error } = await db.from("events").update(values).eq("id", id);
          if (error) throw error;
          if (skyTouched)
            setRow((r) => (r ? { ...r, theme_colors: colours } : r));
        } else {
          const { data, error } = await db
            .from("events")
            .insert({ ...values, hosted: "self" })
            .select("*")
            .single();
          if (error) throw error;
          const created = data as EventRow;
          savedId = created.id;
          banners = (created.banners ?? null) as Record<string, string> | null;
          setId(created.id);
          setRow(created);
          window.history.replaceState(
            null,
            "",
            `/club/event/${created.id}/edit`
          );
        }
        // A colour picked while this save was in flight is not in it: keep
        // it marked as unsaved so the next save writes it.
        const newerPick = skyPicks.current !== picksAtStart;
        setDirty(newerPick);
        setSkyTouched(newerPick);
        if (!savedId) return null;
        if (!(await uploadWaiting(savedId, banners))) {
          setDirty(true);
          return null;
        }
        if (!quiet) setNote({ kind: "ok", text: "Draft saved." });
        return savedId;
      } catch (e) {
        const err = e as { code?: string; message?: string };
        logger.error("[event-form] save failed:", err?.message);
        setNote({
          kind: "err",
          text:
            err?.code === "42703" || err?.code === "PGRST204"
              ? "Some fields need the latest database update (portal audit migration). Ask the admin to run it."
              : err?.code === "23503"
                ? "That category or department no longer exists. Pick another."
                : err?.message || "Couldn't save. Try again.",
        });
        return null;
      } finally {
        setBusy(null);
      }
    },
    [form, id, row, sky, skyColors, skyTouched, uploadWaiting]
  );

  const go = (next: StepId) => {
    // Moving forward checks the current step; going back never blocks.
    const ahead = STEPS.findIndex((s) => s.id === next) > stepIndex;
    if (ahead) {
      const e = stepErrors(step, form);
      setErrors(e);
      if (Object.keys(e).length) {
        setNote({ kind: "err", text: "Fix the highlighted fields first." });
        return;
      }
    }
    setNote(null);
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = async () => {
    for (const s of STEPS) {
      const e = stepErrors(s.id, form);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(s.id);
        setNote({ kind: "err", text: `Fix "${s.label}" before submitting.` });
        return;
      }
    }
    if (
      !window.confirm(
        "Submit this event to the college admin for approval? You can't edit it while they review it."
      )
    )
      return;
    const savedId = await save(true);
    if (!savedId) return;
    setBusy("submit");
    try {
      const res = await fetch(`/api/events/${savedId}/submit`, {
        method: "POST",
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProblems(body.problems ?? []);
        setNote({ kind: "err", text: body.error ?? "Couldn't submit." });
        return;
      }
      router.push(`/club/event/${savedId}`);
    } finally {
      setBusy(null);
    }
  };

  /**
   * Shows a picked poster at once. It uploads now if there is a draft to put
   * it on, or else with the first save (a draft needs a name and a date).
   */
  const pickPoster = async (slot: PosterSlot, file: File) => {
    setPosterProblem(null);
    const problem = await checkPosterFile(slot, file);
    if (problem) {
      setPosterProblem({ shape: slot.shape, text: problem });
      return;
    }
    keepWaiting({
      ...waitingRef.current,
      [slot.shape]: { slot, file, url: URL.createObjectURL(file) },
    });
    if (!id) {
      setDirty(true);
      if (form.name.trim() && form.start_date) await save(true);
      return;
    }
    setBusy("upload");
    const ok = await uploadWaiting(
      id,
      row?.banners as Record<string, string> | null
    );
    setBusy(null);
    if (ok) setNote({ kind: "ok", text: `${slot.title} uploaded.` });
    else setDirty(true);
  };

  const removePosterFile = async (slot: PosterSlot) => {
    setPosterProblem(null);
    if (waitingRef.current[slot.shape]) {
      const rest = { ...waitingRef.current };
      delete rest[slot.shape];
      keepWaiting(rest);
      return;
    }
    if (!id) return;
    setBusy("upload");
    setPosterBusy(slot.shape);
    try {
      const banners = await removePoster({
        eventId: id,
        slot,
        current: row?.banners as Record<string, string> | null,
      });
      setRow((r) => (r ? { ...r, banners } : r));
      setNote({ kind: "ok", text: `${slot.title} removed.` });
    } catch (e) {
      setNote({
        kind: "err",
        text: e instanceof Error ? e.message : "Couldn’t remove it.",
      });
    } finally {
      setBusy(null);
      setPosterBusy(null);
    }
  };

  // ── Field helpers ───────────────────────────────────────────────────────
  const field = (
    k: string,
    label: React.ReactNode,
    input: React.ReactNode,
    opts: { className?: string; hint?: string } = {}
  ) => (
    <div className={opts.className}>
      <label htmlFor={fid(k)} className="og-label">
        {label}
      </label>
      {input}
      {opts.hint && !errors[k] && (
        <p className="og-sub mt-1 text-xs">{opts.hint}</p>
      )}
      {errors[k] && (
        <p
          id={`${fid(k)}-err`}
          className="mt-1.5 flex items-center gap-1 text-xs text-[var(--og-bad-text)]"
        >
          <AlertCircle className="size-3" aria-hidden /> {errors[k]}
        </p>
      )}
    </div>
  );
  type TextKey = {
    [K in keyof Form]: Form[K] extends string ? K : never;
  }[keyof Form];
  const text = (
    k: TextKey,
    props: React.InputHTMLAttributes<HTMLInputElement> = {}
  ) => (
    <input
      id={fid(k)}
      className="og-input"
      value={form[k]}
      onChange={(e) => set(k)(e.target.value as never)}
      aria-invalid={!!errors[k]}
      aria-describedby={errors[k] ? `${fid(k)}-err` : undefined}
      disabled={locked}
      {...props}
    />
  );
  const area = (k: TextKey, rows = 4, placeholder?: string) => (
    <textarea
      id={fid(k)}
      className="og-input"
      rows={rows}
      value={form[k]}
      onChange={(e) => set(k)(e.target.value as never)}
      aria-invalid={!!errors[k]}
      placeholder={placeholder}
      disabled={locked}
    />
  );
  const select = (k: TextKey, opts: readonly { v: string; l: string }[]) => (
    <select
      id={fid(k)}
      className="og-input"
      value={form[k]}
      onChange={(e) => set(k)(e.target.value as never)}
      aria-invalid={!!errors[k]}
      disabled={locked}
    >
      {opts.map((o) => (
        <option key={o.v} value={o.v}>
          {o.l}
        </option>
      ))}
    </select>
  );
  const chips = <T extends string | number>(
    k: "eligible_years" | "eligible_branches" | "target_department_ids",
    options: { v: T; l: string }[]
  ) => (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const list = form[k] as T[];
        const on = list.includes(o.v);
        return (
          <label
            key={String(o.v)}
            className={`og-chip cursor-pointer ${on ? "og-chip--on" : ""}`}
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={on}
              disabled={locked}
              onChange={() =>
                set(k)(
                  (on ? list.filter((x) => x !== o.v) : [...list, o.v]) as never
                )
              }
            />
            {o.l}
          </label>
        );
      })}
    </div>
  );
  const listEditor = (k: "rules" | "guidelines", label: string, ph: string) => (
    <fieldset className="md:col-span-2">
      <legend className="og-label">{label}</legend>
      <ol className="space-y-2">
        {form[k].map((v, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="og-sub w-5 text-right text-xs tabular-nums">
              {i + 1}.
            </span>
            <input
              className="og-input flex-1"
              value={v}
              aria-label={`${label} ${i + 1}`}
              placeholder={ph}
              disabled={locked}
              onChange={(e) =>
                set(k)(form[k].map((x, j) => (j === i ? e.target.value : x)))
              }
            />
            <button
              type="button"
              className="og-icon-btn"
              aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}
              disabled={locked || form[k].length === 1}
              onClick={() => set(k)(form[k].filter((_, j) => j !== i))}
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="og-ghost mt-2 h-8 text-xs"
        disabled={locked}
        onClick={() => set(k)([...form[k], ""])}
      >
        <Plus className="size-3.5" aria-hidden /> Add{" "}
        {label.toLowerCase().replace(/s$/, "")}
      </button>
    </fieldset>
  );

  const waitingUrls = Object.fromEntries(
    Object.entries(waiting).map(([shape, p]) => [shape, p.url])
  );
  const shownBanners = {
    ...((row?.banners ?? {}) as Record<string, string>),
    ...waitingUrls,
  };
  const shownBanner = cardBanner(shownBanners);
  const deptName = (d?: string) =>
    departments.find((x) => x.id === d)?.code ?? "—";
  const fee = Math.max(Number(form.registration_fee) || 0, 0);
  const missing = useMemo(
    () => (id ? submitProblems({ ...toRow(form), club_id: clubId }) : []),
    [form, id, clubId]
  );

  if (loading) return <div className="og-skel h-96" />;
  if (loadError)
    return (
      <div className="og-glass mx-auto mt-16 max-w-md p-8 text-center">
        <p className="text-lg font-semibold">{loadError}</p>
        <Link href="/club" className="og-btn mt-5">
          Back to your events
        </Link>
      </div>
    );

  return (
    <div className="mx-auto w-full max-w-4xl pb-16">
      <header className="og-rise mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={id ? `/club/event/${id}` : "/club"}
            className="og-sub inline-flex items-center gap-1 text-sm hover:underline"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            {id ? "Back to event" : "Your events"}
          </Link>
          <h1 className="og-h1 mt-1 truncate">
            {id ? form.name || "Edit event" : "Create event"}
          </h1>
          <p className="og-sub mt-1 flex flex-wrap items-center gap-2 text-sm">
            <StageBadge stage={stage} />
            Organised by <strong>{clubName || "your club"}</strong>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="og-ghost"
            onClick={() => setPreview(true)}
          >
            <Eye className="size-4" aria-hidden /> Preview
          </button>
          <button
            type="button"
            className="og-ghost"
            onClick={() => save()}
            disabled={!!busy || locked}
          >
            {busy === "save" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Save className="size-4" aria-hidden />
            )}
            Save draft
          </button>
        </div>
      </header>

      {locked && (
        <p className="og-note og-note--info mb-4">
          This event is with the college admin for approval, so it can&apos;t be
          edited now. You&apos;ll be able to edit it again if they send it back.
        </p>
      )}
      {row?.status === "rejected" &&
        typeof row.review_feedback === "string" && (
          <p className="og-note og-note--err mb-4">
            <span>
              <strong>Admin feedback:</strong> {row.review_feedback}
            </span>
          </p>
        )}

      {/* Progress */}
      <nav aria-label="Form steps" className="mb-6">
        <ol className="flex flex-wrap gap-2">
          {STEPS.map((s, i) => {
            const done = i < stepIndex;
            const current = s.id === step;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => go(s.id)}
                  aria-current={current ? "step" : undefined}
                  className={`og-chip ${current ? "og-chip--on" : ""}`}
                >
                  <span className="mr-1.5 tabular-nums">
                    {done ? (
                      <Check className="inline size-3" aria-hidden />
                    ) : (
                      i + 1
                    )}
                  </span>
                  {s.label}
                </button>
              </li>
            );
          })}
        </ol>
        <div
          className="mt-3 h-1 overflow-hidden rounded-full bg-[var(--og-line)]"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={stepIndex + 1}
          aria-label={`Step ${stepIndex + 1} of ${STEPS.length}`}
        >
          <div
            className="h-full bg-[var(--og-violet-ink,#7c3aed)] transition-all"
            style={{ width: `${((stepIndex + 1) / STEPS.length) * 100}%` }}
          />
        </div>
      </nav>

      <section className="og-glass og-rise p-5 sm:p-7">
        <h2 className="mb-5 text-lg font-semibold">{STEPS[stepIndex].label}</h2>

        {step === "basics" && (
          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
            {field(
              "name",
              "Event name",
              text("name", { maxLength: 120, placeholder: "HackMLRIT 2027" }),
              { className: "md:col-span-2" }
            )}
            {field(
              "description",
              "Event description",
              area(
                "description",
                6,
                "What happens, who it's for, what students take away"
              ),
              { className: "md:col-span-2" }
            )}
            <div className="md:col-span-2">
              <p className="og-label">Event posters</p>
              <PosterSlots
                banners={shownBanners}
                waiting={Object.keys(waiting) as PosterShape[]}
                busy={posterBusy}
                disabled={locked}
                problem={posterProblem}
                onPick={(slot, file) => void pickPoster(slot, file)}
                onRemove={(slot) => void removePosterFile(slot)}
              />
            </div>
            <div className="md:col-span-2">
              <p className="og-label">Event page colours</p>
              <SkyThemePicker
                value={sky}
                disabled={locked}
                customColors={skyColors}
                posterUrl={shownBanner}
                onChange={(key) => {
                  setSky(key);
                  pickedSky();
                }}
                onCustomColors={(colors) => {
                  setSkyColors(colors);
                  pickedSky();
                }}
              />
              <p className="og-sub mt-2 text-xs">
                Students see these colours behind your event when they open it.
                &ldquo;From poster&rdquo; uses the colours of your poster.
              </p>
              <SkyPreview
                theme={resolveSky(sky, skyColors)}
                posterUrl={shownBanner}
                seed={id ?? "new-event"}
              />
            </div>
            {field(
              "category",
              "Event category",
              select("category", [
                { v: "", l: "Pick a category" },
                ...categories.map((c) => ({ v: c.value, l: c.label })),
              ])
            )}
            {field("event_scope", "Event type", select("event_scope", SCOPES))}
            <div>
              <p className="og-label">Organising club</p>
              <p
                className="og-input flex items-center opacity-80"
                aria-readonly
              >
                {clubName || "Your club"}
              </p>
              <p className="og-sub mt-1 text-xs">
                Always your club. It can&apos;t be changed.
              </p>
            </div>
            {field(
              "organising_department_id",
              "Organising department",
              select("organising_department_id", [
                { v: "", l: "Pick a department" },
                ...departments.map((d) => ({
                  v: d.id,
                  l: `${d.code} — ${d.name}`,
                })),
              ])
            )}
            {field(
              "contact_name",
              "Event coordinator name",
              text("contact_name", { placeholder: "Full name" })
            )}
            {field(
              "contact_email",
              "Contact email",
              text("contact_email", {
                type: "email",
                placeholder: "coordinator@mlrit.ac.in",
              })
            )}
            {field(
              "contact_phone",
              "Contact phone number",
              text("contact_phone", { type: "tel", placeholder: "98765 43210" })
            )}
          </div>
        )}

        {step === "eligibility" && (
          <div className="grid gap-y-6">
            <p className="og-sub text-sm">
              The organising department (
              {deptName(form.organising_department_id)}) runs the event. Below
              is who can take part — it can be wider.
            </p>
            <div>
              <p className="og-label">
                Eligible departments (none picked = all departments)
              </p>
              {chips(
                "target_department_ids",
                departments.map((d) => ({ v: d.id, l: d.code }))
              )}
            </div>
            <div>
              <p className="og-label">
                Eligible academic years (none = all years)
              </p>
              {chips(
                "eligible_years",
                [1, 2, 3, 4].map((y) => ({ v: y, l: `Year ${y}` }))
              )}
            </div>
            <div>
              <p className="og-label">
                Eligible branches (none = all branches)
              </p>
              {chips(
                "eligible_branches",
                BRANCH_OPTIONS.map((b) => ({ v: b, l: b }))
              )}
              <p className="og-sub mt-2 text-xs">
                Year and branch are checked from each student&apos;s roll number
                when they register.
              </p>
            </div>
          </div>
        )}

        {step === "schedule" && (
          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
            {field(
              "start_date",
              "Event start date",
              text("start_date", { type: "date", min: localDate(new Date()) })
            )}
            {field(
              "start_time",
              "Event start time",
              text("start_time", { type: "time" })
            )}
            {field(
              "end_date",
              "Event end date",
              text("end_date", { type: "date", min: form.start_date }),
              { hint: "Leave empty for a one-day event." }
            )}
            {field(
              "end_time",
              "Event end time",
              text("end_time", { type: "time" })
            )}
            {field(
              "reg_opens",
              "Registration opens",
              text("reg_opens", { type: "datetime-local" }),
              { hint: "Empty = when the admin publishes it." }
            )}
            {field(
              "reg_closes",
              "Registration closes (deadline)",
              text("reg_closes", {
                type: "datetime-local",
                min: form.reg_opens,
              }),
              { hint: "Empty = when the event starts." }
            )}
            <div className="md:col-span-2">
              <span className="og-label" id={fid("event_mode")}>
                Event mode
              </span>
              <div
                className="og-switch"
                role="group"
                aria-labelledby={fid("event_mode")}
              >
                {(
                  [
                    ["in_person", "Offline"],
                    ["online", "Online"],
                    ["hybrid", "Hybrid"],
                  ] as const
                ).map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={form.event_mode === v}
                    disabled={locked}
                    onClick={() => set("event_mode")(v)}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            {form.event_mode !== "online" &&
              field(
                "venue",
                "Venue",
                text("venue", { placeholder: "Seminar Hall, Block A" })
              )}
            {form.event_mode !== "in_person" &&
              field(
                "meeting_link",
                "Online meeting link",
                text("meeting_link", {
                  type: "url",
                  placeholder: "https://meet.google.com/…",
                }),
                { hint: "Shown to registered students." }
              )}
          </div>
        )}

        {step === "registration" && (
          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <span className="og-label" id={fid("participation")}>
                Registration type
              </span>
              <div
                className="og-switch"
                role="group"
                aria-labelledby={fid("participation")}
              >
                {(
                  [
                    ["individual", "Individual"],
                    ["team", "Team"],
                    ["both", "Both"],
                  ] as const
                ).map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={form.participation === v}
                    disabled={locked}
                    onClick={() => set("participation")(v)}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            {form.participation !== "individual" && (
              <>
                {field(
                  "team_min",
                  "Minimum team size",
                  text("team_min", { type: "number", min: 1, max: 20 })
                )}
                {field(
                  "team_max",
                  "Maximum team size",
                  text("team_max", { type: "number", min: 1, max: 20 })
                )}
              </>
            )}
            {field(
              "max_participants",
              form.participation === "team"
                ? "Maximum teams"
                : "Maximum registrations",
              text("max_participants", {
                type: "number",
                min: 1,
                placeholder: "No limit",
              }),
              {
                hint:
                  form.participation === "team"
                    ? "Counts teams. Empty = no limit."
                    : "Empty = no limit.",
              }
            )}
            {field(
              "registration_fee",
              "Registration fee (₹)",
              <div className="relative">
                <span className="og-sub pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">
                  ₹
                </span>
                {text("registration_fee", {
                  type: "number",
                  min: 0,
                  step: 1,
                  className: "og-input pl-7",
                })}
              </div>,
              {
                hint: fee > 0 ? `Students pay ${formatINR(fee)}.` : "₹0 — Free",
              }
            )}
            {fee > 0 &&
              field(
                "payment_instructions",
                "Payment instructions",
                area(
                  "payment_instructions",
                  3,
                  "UPI ID / pay at the desk / bring the receipt…"
                ),
                { className: "md:col-span-2" }
              )}
            <p className="og-sub text-sm md:col-span-2">
              Registration deadline:{" "}
              <strong>
                {form.reg_closes
                  ? new Date(form.reg_closes).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                  : "when the event starts"}
              </strong>{" "}
              (set in Date &amp; venue).
            </p>
          </div>
        )}

        {step === "rules" && (
          <div className="grid gap-x-6 gap-y-6 md:grid-cols-2">
            {listEditor(
              "rules",
              "Rules",
              "e.g. Each team brings its own laptops"
            )}
            {listEditor(
              "guidelines",
              "Guidelines",
              "e.g. Report 30 minutes early"
            )}
            {field(
              "required_materials",
              "Required materials",
              area("required_materials", 3, "Laptop, college ID…")
            )}
            {field(
              "prizes",
              "Prizes and rewards",
              area(
                "prizes",
                3,
                "1st: ₹10,000 · 2nd: ₹5,000 · Certificates for all"
              )
            )}
            {field(
              "judging_criteria",
              "Judging criteria",
              area("judging_criteria", 3, "Innovation 30%, execution 40%…")
            )}
            {field(
              "additional_instructions",
              "Additional instructions",
              area("additional_instructions", 3)
            )}
            <fieldset className="md:col-span-2">
              <legend className="og-label">Frequently asked questions</legend>
              <div className="space-y-3">
                {form.faqs.map((q, i) => (
                  <div
                    key={i}
                    className="grid gap-2 rounded-lg border border-[var(--og-line)] p-3 sm:grid-cols-[1fr_auto]"
                  >
                    <div className="grid gap-2">
                      <input
                        className="og-input"
                        placeholder="Question"
                        aria-label={`Question ${i + 1}`}
                        value={q.q}
                        disabled={locked}
                        onChange={(e) =>
                          set("faqs")(
                            form.faqs.map((x, j) =>
                              j === i ? { ...x, q: e.target.value } : x
                            )
                          )
                        }
                      />
                      <textarea
                        className="og-input"
                        rows={2}
                        placeholder="Answer"
                        aria-label={`Answer ${i + 1}`}
                        value={q.a}
                        disabled={locked}
                        onChange={(e) =>
                          set("faqs")(
                            form.faqs.map((x, j) =>
                              j === i ? { ...x, a: e.target.value } : x
                            )
                          )
                        }
                      />
                    </div>
                    <button
                      type="button"
                      className="og-icon-btn self-start"
                      aria-label={`Remove question ${i + 1}`}
                      disabled={locked}
                      onClick={() =>
                        set("faqs")(form.faqs.filter((_, j) => j !== i))
                      }
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="og-ghost mt-2 h-8 text-xs"
                disabled={locked}
                onClick={() => set("faqs")([...form.faqs, { q: "", a: "" }])}
              >
                <Plus className="size-3.5" aria-hidden /> Add question
              </button>
            </fieldset>
          </div>
        )}

        {step === "review" && (
          <div className="space-y-5">
            <Summary
              form={form}
              clubName={clubName}
              deptName={deptName}
              departments={departments}
              categoryText={
                categories.find((c) => c.value === form.category)?.label
              }
            />
            {(problems.length > 0 || (id && missing.length > 0)) && (
              <div className="og-note og-note--err block">
                <p className="font-semibold">Before you can submit</p>
                <ul className="mt-1 list-disc pl-5">
                  {(problems.length ? problems : missing).map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="og-sub text-sm">
              After you submit, the event waits in{" "}
              <strong>Pending approval</strong>. It goes public only after the
              college admin approves it.
            </p>
          </div>
        )}

        {note && (
          <p
            role={note.kind === "err" ? "alert" : "status"}
            className={`og-note mt-6 ${note.kind === "err" ? "og-note--err" : "og-note--ok"}`}
          >
            {note.text}
          </p>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--og-line)] pt-5">
          <button
            type="button"
            className="og-ghost"
            disabled={stepIndex === 0}
            onClick={() => go(STEPS[stepIndex - 1].id)}
          >
            <ArrowLeft className="size-4" aria-hidden /> Back
          </button>
          {step !== "review" ? (
            <button
              type="button"
              className="og-btn"
              onClick={() => go(STEPS[stepIndex + 1].id)}
            >
              Next <ArrowRight className="size-4" aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              className="og-btn"
              onClick={submit}
              disabled={
                !!busy || locked || !(stage === "draft" || stage === "rejected")
              }
              title={
                stage === "draft" || stage === "rejected"
                  ? undefined
                  : "Already submitted or approved"
              }
            >
              {busy === "submit" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Send className="size-4" aria-hidden />
              )}
              {stage === "rejected"
                ? "Resubmit for admin approval"
                : "Submit for admin approval"}
            </button>
          )}
        </div>
      </section>

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Event preview"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4"
          onClick={(e) => e.target === e.currentTarget && setPreview(false)}
        >
          <div className="og-glass relative my-8 w-full max-w-3xl p-6">
            <button
              type="button"
              className="og-icon-btn absolute right-3 top-3"
              aria-label="Close preview"
              onClick={() => setPreview(false)}
            >
              <X className="size-4" aria-hidden />
            </button>
            <p className="og-sub text-xs uppercase tracking-wider">
              Preview — how students will see it
            </p>
            {shownBanner && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={shownBanner}
                alt=""
                className="mt-3 aspect-video w-full rounded-lg object-cover"
              />
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <CategoryBadge category={form.category} />
            </div>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight">
              {form.name || "Untitled event"}
            </h2>
            <p className="og-sub mt-1 text-sm">by {clubName || "your club"}</p>
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed">
              {form.description || "No description yet."}
            </p>
            <div className="mt-5">
              <Summary
                form={form}
                clubName={clubName}
                deptName={deptName}
                departments={departments}
                categoryText={
                  categories.find((c) => c.value === form.category)?.label
                }
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Summary({
  form,
  clubName,
  deptName,
  departments,
  categoryText,
}: {
  form: Form;
  clubName: string;
  deptName: (id?: string) => string;
  departments: Dept[];
  categoryText?: string;
}) {
  const fee = Math.max(Number(form.registration_fee) || 0, 0);
  const when = (d: string, t: string) =>
    d
      ? new Date(`${d}T${t}`).toLocaleString("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "—";
  const dt = (v: string) =>
    v
      ? new Date(v).toLocaleString("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : null;
  const rows: [string, string][] = [
    ["Category", categoryText ?? "—"],
    ["Event type", SCOPES.find((s) => s.v === form.event_scope)?.l ?? "—"],
    ["Organising club", clubName || "Your club"],
    ["Organising department", deptName(form.organising_department_id)],
    [
      "Eligible departments",
      form.target_department_ids.length
        ? form.target_department_ids
            .map((d) => departments.find((x) => x.id === d)?.code ?? "?")
            .join(", ")
        : "All",
    ],
    [
      "Eligible years",
      form.eligible_years.length
        ? [...form.eligible_years]
            .sort()
            .map((y) => `Year ${y}`)
            .join(", ")
        : "All",
    ],
    [
      "Eligible branches",
      form.eligible_branches.length ? form.eligible_branches.join(", ") : "All",
    ],
    ["Starts", when(form.start_date, form.start_time)],
    ["Ends", when(form.end_date || form.start_date, form.end_time)],
    [
      "Registration",
      `${dt(form.reg_opens) ?? "When published"} → ${dt(form.reg_closes) ?? "event start"}`,
    ],
    [
      "Mode",
      form.event_mode === "in_person"
        ? "Offline"
        : form.event_mode === "online"
          ? "Online"
          : "Hybrid",
    ],
    ["Venue", form.event_mode === "online" ? "Online" : form.venue || "—"],
    [
      "Registration type",
      form.participation === "individual"
        ? "Individual"
        : `${form.participation === "both" ? "Individual or team" : "Team"} (${form.team_min || "?"}–${form.team_max || "?"} members)`,
    ],
    [
      "Capacity",
      form.max_participants ? `Up to ${form.max_participants}` : "No limit",
    ],
    ["Fee", fee ? formatINR(fee) : "₹0 — Free"],
    [
      "Coordinator",
      [form.contact_name, form.contact_email, form.contact_phone]
        .filter(Boolean)
        .join(" · ") || "—",
    ],
  ];
  const blocks: [string, string][] = [
    [
      "Rules",
      form.rules
        .filter((x) => x.trim())
        .map((x, i) => `${i + 1}. ${x}`)
        .join("\n"),
    ],
    [
      "Guidelines",
      form.guidelines
        .filter((x) => x.trim())
        .map((x, i) => `${i + 1}. ${x}`)
        .join("\n"),
    ],
    ["Required materials", form.required_materials],
    ["Prizes and rewards", form.prizes],
    ["Judging criteria", form.judging_criteria],
    ["Payment instructions", fee ? form.payment_instructions : ""],
    ["Additional instructions", form.additional_instructions],
  ];
  return (
    <div className="space-y-4">
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="og-sub text-xs">{k}</dt>
            <dd className="break-words">{v}</dd>
          </div>
        ))}
      </dl>
      {blocks
        .filter(([, v]) => v && v.trim())
        .map(([k, v]) => (
          <section key={k} className="text-sm">
            <h3 className="og-sub text-xs">{k}</h3>
            <p className="whitespace-pre-line">{v}</p>
          </section>
        ))}
      {form.faqs.some((f) => f.q.trim()) && (
        <section className="text-sm">
          <h3 className="og-sub text-xs">FAQs</h3>
          <dl className="mt-1 space-y-2">
            {form.faqs
              .filter((f) => f.q.trim())
              .map((f, i) => (
                <div key={i}>
                  <dt className="font-medium">{f.q}</dt>
                  <dd className="og-sub">{f.a}</dd>
                </div>
              ))}
          </dl>
        </section>
      )}
    </div>
  );
}
