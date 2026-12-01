// Pieces OB/GYN OS's website shares between its widgets, cards and her
// page: the due date from a last period (POST /api/public/site/due-date,
// remembered while the visitor moves between screens), the 40 weeks as
// three trimesters, the clinic's schedule as steps (done, next, later),
// the law line beside scans, and the doctors' lines. Every date, week,
// price and medical word comes from the API.

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { ObgynDueCard, SiteDoctor, StepItem } from "../../../../shared/products/obgyn/site.ts";
import type { SiteAnswer } from "../../../../shared/site.ts";
import { post } from "../../../lib/api.ts";
import { problem } from "../../../site/api.ts";
import { Icon } from "../../../site/icons.tsx";
import { cx, Tag } from "../../../site/kit.tsx";
import type { Hue, SiteData } from "../../../site/registry.ts";

export const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
/** Lower-cases a label's first word only when it's an ordinary word ("Now, until…", "Today at…"), never a day's name. */
export const lowerLead = (s: string) => (/^(Now|From|Until|About|Was|Due|Next|Today|Tomorrow|In|Every|After)\b/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
/** "today at 5:20 pm", "on Thu 3 Dec at 12 pm". */
export const whenLabel = (label: string) => (/^(Today|Tomorrow)\b/.test(label) ? lowerLead(label) : `on ${label}`);

// ---------- The due date ----------

export interface DueState {
  /** The first day of the last period, YYYY-MM-DD, as typed. */
  lmp: string;
  card: ObgynDueCard | null;
  answer: SiteAnswer | null;
  error: string | null;
  busy: boolean;
}

const EMPTY: DueState = { lmp: "", card: null, answer: null, error: null, busy: false };
let due: DueState = EMPTY;
const subs = new Set<() => void>();
const setDue = (patch: Partial<DueState>) => {
  due = { ...due, ...patch };
  for (const f of subs) f();
};

/** Dates the assistant worked out, for the Due date and Pregnancy screens. */
export const rememberDue = (card: ObgynDueCard) => {
  if (due.card?.lmp !== card.lmp || due.card.steps.length !== card.steps.length) setDue({ lmp: card.lmp, card, error: null, busy: false });
};

/** POST /api/public/site/due-date: the assistant's answer, with the due card (and the next step's free times). */
export const dueDate = (b: { lmp?: string; weeks?: number; days?: number }) => post<SiteAnswer>("/public/site/due-date", b);

/** The visitor's due date, kept while they move between screens (never stored, never sent anywhere else). A ?lmp= address fills it in. */
export function useDue(): DueState & { work: (lmp: string) => Promise<void>; set: (lmp: string) => void } {
  const state = useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => due,
    () => due,
  );
  const [asked] = useState(() => {
    const q = typeof location === "undefined" ? "" : (new URLSearchParams(location.search).get("lmp") ?? "");
    return /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : "";
  });
  const work = async (lmp: string) => {
    if (!lmp) return setDue({ error: "Enter the first day of your last period." });
    setDue({ lmp, busy: true, error: null });
    try {
      const r = await dueDate({ lmp });
      const card = (r.cards ?? []).find((c): c is ObgynDueCard => c.type === "obgyn_due") ?? null;
      setDue({ card, answer: r, busy: false, error: card ? null : r.reply });
    } catch (e) {
      setDue({ busy: false, error: problem(e), card: null, answer: null });
    }
  };
  useEffect(() => {
    // Once, from the address.
    if (asked && !due.lmp) void work(asked);
  }, [asked]);
  return { ...state, work, set: (lmp) => setDue({ lmp, error: null }) };
}

// ---------- The trimesters ----------

/** The 40 weeks as three trimesters (as the API counts them: to 14 weeks, to 28, to 40), filled up to today, with a marker. */
export function Trimesters({ progress, trimester }: { progress: number; trimester: 0 | 1 | 2 | 3 }) {
  const days = Math.round(Math.max(0, Math.min(1, progress)) * 280);
  const parts = [
    { from: 0, to: 98, k: "1st" },
    { from: 98, to: 196, k: "2nd" },
    { from: 196, to: 280, k: "3rd" },
  ];
  return (
    <div className="tri" aria-hidden="true">
      <div className="tri__bar">
        {parts.map((p) => (
          <i key={p.k} style={{ flex: p.to - p.from, ["--fill" as string]: `${Math.round(Math.max(0, Math.min(1, (days - p.from) / (p.to - p.from))) * 100)}%` }} />
        ))}
        {trimester > 0 && <span className="tri__pin" style={{ left: `${(days / 280) * 100}%` }} />}
      </div>
      <p className="tri__k mono">
        {parts.map((p, i) => (
          <span key={p.k} style={{ flex: p.to - p.from }} className={trimester === i + 1 ? "is-now" : undefined}>
            {p.k}
          </span>
        ))}
      </p>
    </div>
  );
}

// ---------- The schedule ----------

/** How a step looks: done, booked, next, due or later. */
export function stepLook(s: StepItem, next: StepItem | null): string {
  if (s.status === "done" || s.status === "past" || s.status === "missed" || s.status === "skipped") return "is-done";
  if (next && s.id === next.id) return "is-next";
  if (s.status === "booked") return "is-booked";
  if (s.status === "due" || s.status === "overdue" || s.status === "now") return "is-due";
  return "is-later";
}

export interface StepListProps {
  steps: StepItem[];
  next: StepItem | null;
  /** "Today: 20 weeks 3 days", placed before the first step still to come. */
  today?: string;
  /** Each step's button (Book, Change), or null. */
  act: (s: StepItem) => ReactNode;
  /** The extra line under a step (her records' note, or its window and price). */
  sub: (s: StepItem) => string;
  /** The due date, as its own row before the steps after the birth. */
  due?: { weeks: string; label: string } | null;
  label: string;
  /** Today's date: steps already under way (a series of visits that has started) then sit after the done ones, above today. */
  on?: string;
}

/** Done first, then the steps already under way, then the rest, each group in the clinic's order. */
function inOrder(steps: StepItem[], next: StepItem | null, on?: string): StepItem[] {
  if (!on) return steps;
  const group = (s: StepItem) => (stepLook(s, next) === "is-done" ? 0 : s.id !== next?.id && !!s.from && s.from <= on ? 1 : 2);
  return steps
    .map((s, i) => ({ s, i, g: group(s) }))
    .sort((a, b) => a.g - b.g || a.i - b.i)
    .map((x) => x.s);
}

/** The clinic's schedule as a line of steps, with today marked. */
export function StepList({ steps: given, next, today, act, sub, due: dueRow, label, on }: StepListProps) {
  const steps = inOrder(given, next, on);
  // Today sits just before the next step (else before the first one still to come).
  const atNext = next ? steps.findIndex((s) => s.id === next.id) : -1;
  const firstToCome = atNext >= 0 ? atNext : steps.findIndex((s) => !["done", "past", "missed", "skipped"].includes(s.status));
  const afterBirth = steps.findIndex((s) => /after the birth/i.test(s.weeks_label));
  return (
    <ol className="sched" aria-label={label}>
      {steps.map((s, i) => (
        <StepRows key={s.id} s={s} i={i} firstToCome={firstToCome} afterBirth={afterBirth} today={today} next={next} act={act} sub={sub} due={dueRow} />
      ))}
      {afterBirth < 0 && dueRow && <DueRow due={dueRow} />}
    </ol>
  );
}

function DueRow({ due: d }: { due: { weeks: string; label: string } }) {
  return (
    <li className="sched__step is-later sched__step--due">
      <span className="sched__mark" aria-hidden="true">
        <Icon name="baby" />
      </span>
      <p className="sched__wk mono">{d.weeks}</p>
      <div className="sched__what">
        <p className="sched__name">Your due date</p>
        <p className="sched__sub">{d.label}</p>
      </div>
      <div className="sched__act" />
    </li>
  );
}

function StepRows({ s, i, firstToCome, afterBirth, today, next, act, sub, due: d }: { s: StepItem; i: number; firstToCome: number; afterBirth: number; today?: string; next: StepItem | null; act: StepListProps["act"]; sub: StepListProps["sub"]; due: StepListProps["due"] }) {
  const look = stepLook(s, next);
  const done = look === "is-done";
  const status = s.status === "past" ? "Past" : s.status_label;
  return (
    <>
      {today && i === firstToCome && (
        <li className="sched__today">
          <span>
            <Icon name="pin" />
            {today}
          </span>
        </li>
      )}
      {d && i === afterBirth && <DueRow due={d} />}
      <li className={cx("sched__step", look)}>
        <span className="sched__mark" aria-hidden="true">
          {done ? <Icon name="check" /> : look === "is-booked" ? <Icon name="cal" /> : null}
        </span>
        <p className="sched__wk mono">{s.weeks_label}</p>
        <div className="sched__what">
          <p className="sched__name">
            {s.name}
            {look === "is-next" && <Tag tone="accent">Next</Tag>}
          </p>
          <p className="sched__sub">
            {sub(s)}
            <span className="sr-only">. {status}</span>
          </p>
        </div>
        <div className="sched__act">
          {act(s) ??
            (done ? (
              <Tag tone={s.status === "done" ? "ok" : undefined} icon={s.status === "done" ? "check" : undefined}>
                {status}
              </Tag>
            ) : null)}
        </div>
      </li>
    </>
  );
}

// ---------- The law, beside scans ----------

/** The API's line about the baby's sex and the law (PCPNDT), wherever scans are offered. */
export function LawLine({ text, className }: { text: string; className?: string }) {
  if (!text) return null;
  return (
    <p className={cx("ob-law", className)}>
      <Icon name="shield" />
      <span>{text}</span>
    </p>
  );
}

// ---------- Doctors ----------

const TONES: Exclude<Hue, "plain">[] = ["b", "c", "d", "e", "a"];
export const doctorTone = (x: SiteData, id: string) => TONES[Math.max(0, (x.site.obgyn?.doctors ?? []).findIndex((d) => d.id === id)) % TONES.length]!;

/** "Obstetrician and gynaecologist: pregnancy care, high-risk pregnancy, deliveries". */
export const doctorRole = (d: Pick<SiteDoctor, "specialty_label" | "focus">) => [d.specialty_label, d.focus ? lowerFirst(d.focus) : ""].filter(Boolean).join(": ");

/** Under a doctor on the board: a visiting doctor's days, else their focus. */
export const doctorShort = (d: SiteDoctor | undefined) => (!d ? "" : d.kind === "visiting" && d.days_label ? d.days_label : d.focus);
