// What Dance OS's pages share: the API's shapes (worker/products/dance/),
// the studio's lookups, words for times, classes and states, and small
// pieces: a class's state, places left, a roll call's progress, a style's
// colour and a confirm dialog.

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { entity } from "../../../shared/entities.ts";
import { addDays, daysBetween, formatDate, formatTime, localNow, minutesOf, type LocalNow } from "../../../shared/dates.ts";
import { plural } from "../../../shared/format.ts";
import { useBoot } from "../../app/boot.tsx";
import { useApi } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Badge, Button } from "../../components/ui.tsx";
import "./dance.css";

// ---------- The API's shapes ----------

export interface Slot {
  id: string;
  day: string;
  start: string;
  end: string;
}

/** A batch as the API sums it up (lite() in worker/products/dance/api.ts). */
export interface BatchLite {
  id: string;
  name: string;
  style: string;
  style_label: string;
  level: string;
  level_label: string;
  ages_label: string;
  age_min: number | null;
  age_max: number | null;
  when_label: string;
  short_label: string;
  slots: Slot[];
  instructor_id: string;
  instructor: string;
  room: string;
  room_name: string;
  capacity: number;
  students: number;
  free: number;
  plan_id: string;
  plan_name: string;
  status: string;
}

/** One class: a batch on one date, with holidays and one-off changes applied. */
export interface Session {
  batch_id: string;
  batch: string;
  style: string;
  level: string;
  date: string;
  start: string;
  end: string;
  room: string;
  room_name: string;
  instructor_id: string;
  instructor: string;
  batch_instructor_id: string;
  status: "on" | "changed" | "cancelled" | "holiday";
  note: string;
  change_id: string | null;
  capacity: number;
  enrolled: number;
  trials: number;
  makeups: number;
  free: number;
  age_min: number | null;
  age_max: number | null;
  /** Students marked so far (timetable, Today). */
  marked?: number;
  /** The asker teaches it (timetable). */
  mine?: boolean;
}

export interface Holiday {
  date: string;
  end: string;
  name: string;
}

export interface Rehearsal {
  id: string;
  date: string;
  start: string;
  end: string;
  place: string;
  items: string;
  note: string;
}

export interface Package {
  id: string;
  name: string;
  kind: string;
  songs: number;
  sessions: number;
  price: number;
  about: string;
}

export interface Plan {
  name: string;
  kind: string;
  price?: number;
  classes_per_week?: number | null;
  months?: number | null;
  classes?: number | null;
  valid_days?: number | null;
  styles?: string[];
  audience?: string;
  sibling?: boolean;
  online?: boolean;
  about?: string;
  status?: string;
}

/** GET /api/dance/lookups. Parts a role may not see are null. */
export interface Lookups {
  styles: { id: string; label: string; classical: boolean }[];
  levels: { id: string; label: string }[];
  rooms: { id: string; name: string; about: string; capacity: number; hire_rate?: number }[];
  hours: Record<string, [string, string][]>;
  holidays: Holiday[];
  makeup: { enabled: boolean; window: "month" | "30_days"; absent_earns: boolean; age_leeway: number; per_month: number };
  plans: { id: string; title: string; status?: string | null; data: Plan }[];
  instructors: { id: string; name: string; styles: string[]; user_id: string; status: string }[];
  batches: BatchLite[];
  fees: { invoice_day: number; due_day: number; sibling_pct: number; registration: number; registration_note: string } | null;
  choreo: { packages: Package[]; extra_song: number; extra_session: number; note: string } | null;
  private_rate: number | null;
}

export interface Student {
  name: string;
  dob: string;
  age: number | null;
  guardian_name: string;
  guardian_relation: string;
  phone: string;
  email: string;
  language: string;
  batches: string[] | null;
  styles: string[];
  level: string;
  start_date: string;
  left_on: string;
  medical: string;
  emergency_name: string;
  emergency_phone: string;
  costume_size: string;
  birthday_wishes: boolean;
  source: string;
  registration_billed: boolean;
  notes: string;
  status: string;
}

export interface Enrol {
  student_id: string;
  student_name: string;
  plan_id: string;
  plan_name: string;
  batches: string[] | null;
  start: string;
  renews_on: string;
  price: number | null;
  sibling: boolean;
  discount_pct: number | null;
  classes_left: number | null;
  valid_until: string;
  billed_until: string;
  notes: string;
  status: string;
}

export interface Trial {
  name: string;
  phone: string;
  child_name: string;
  age: number | null;
  style: string;
  batch_id: string;
  batch_name: string;
  date: string;
  time: string;
  source: string;
  follow_up: string;
  student_id: string;
  reminded_at: string;
  followed_at: string;
  notes: string;
  status: string;
}

export interface Instructor {
  name: string;
  user_id: string;
  phone: string;
  styles: string[];
  bio: string;
  pay_basis?: string;
  per_class?: number | null;
  share_pct?: number | null;
  on_site: boolean;
  status: string;
}

export interface Show {
  name: string;
  kind: string;
  date: string;
  time: string;
  venue: string;
  address: string;
  costume_fee: number | null;
  rehearsals: Rehearsal[] | null;
  about: string;
  on_site: boolean;
  status: string;
}

export interface ShowItem {
  show_id: string;
  show_name: string;
  name: string;
  batch_id: string;
  batch_name: string;
  song: string;
  minutes: number | null;
  order: number | null;
  costume_fee: number | null;
  notes: string;
}

export interface ChoreoSession {
  id: string;
  date: string;
  start: string;
  end: string;
  place: string;
  note: string;
  done: boolean;
}

export interface Choreo {
  customer: string;
  phone: string;
  email: string;
  kind: string;
  event_date: string;
  venue: string;
  dancers: number | null;
  songs: number | null;
  sessions: number | null;
  location: string;
  address: string;
  package: string;
  price: number | null;
  advance: number | null;
  schedule: ChoreoSession[] | null;
  instructor_id: string;
  instructor_name: string;
  source: string;
  message: string;
  lost_reason: string;
  notes: string;
  status: string;
}

export interface Lesson {
  name: string;
  student_id: string;
  phone: string;
  instructor_id: string;
  instructor_name: string;
  style: string;
  date: string;
  start: string;
  end: string;
  room: string;
  price: number | null;
  invoice_id: string;
  notes: string;
  status: string;
}

export interface Hire {
  name: string;
  phone: string;
  room: string;
  date: string;
  start: string;
  end: string;
  purpose: string;
  price: number | null;
  invoice_id: string;
  notes: string;
  status: string;
}

export interface Exam {
  student_id: string;
  student_name: string;
  style: string;
  board: string;
  grade: string;
  exam_date: string;
  centre: string;
  fee: number | null;
  invoice_id: string;
  marks: string;
  status: string;
}

export interface Note {
  student_id: string;
  student_name: string;
  batch_id: string;
  batch_name: string;
  date: string;
  text: string;
  shared: boolean;
  author: string;
}

/** A money amount with its words, as the estimate and quote give it. */
export interface Amount {
  amount: number;
  label: string;
}

/** POST /api/dance/choreo/estimate (and GET /choreo/:id's estimate). */
export interface Estimate {
  kind: string;
  kind_label: string;
  package: { id: string; name: string; songs: number; sessions: number; price: Amount; about: string };
  dancers: number | null;
  songs: number;
  sessions: number;
  extra_songs: number;
  extra_sessions: number;
  lines: { label: string; amount: Amount }[];
  total: Amount;
  date: string | null;
  date_label: string;
  weeks: number | null;
  pace: string;
  location: string | null;
  notes: string[];
}

/** An invoice as the Dance API lists it on a student, a booking or the fees page. */
export interface InvoiceRow {
  id: string;
  number: string;
  date: string;
  due_date?: string;
  label: string;
  total: number;
  paid: number;
  due: number;
  status: string;
  billed_to?: string;
  student_id?: string;
  phone?: string;
  days_late?: number;
}

// ---------- The studio's lookups ----------

/** Styles, levels, rooms, batches, plans and instructors: what forms and filters need. */
export function useLookups() {
  return useApi<Lookups>("/dance/lookups", { staleTime: 60_000 });
}

/** A style's name, or its id when the studio has since removed it. */
export const styleName = (l: Lookups | undefined, id: string) => l?.styles.find((s) => s.id === id)?.label ?? id;
export const levelName = (l: Lookups | undefined, id: string) => (id ? (l?.levels.find((s) => s.id === id)?.label ?? id) : "");
export const roomName = (l: Lookups | undefined, id: string) => l?.rooms.find((r) => r.id === id)?.name ?? id;

/** Eight soft colours for styles, in the order the studio lists them (decoration only: text stays ink). */
const STYLE_COLOURS = ["#e11d48", "#7c3aed", "#0891b2", "#ea580c", "#16a34a", "#db2777", "#2563eb", "#ca8a04"];
export function styleColour(l: Lookups | undefined, id: string): string {
  const i = l?.styles.findIndex((s) => s.id === id) ?? -1;
  return STYLE_COLOURS[(i < 0 ? 0 : i) % STYLE_COLOURS.length]!;
}

// ---------- Labels for stored values ----------

const optionsOf = (ent: string, key: string) => entity(ent)?.fields.find((f) => f.key === key)?.options;
export const labelOf = (ent: string, key: string, v: unknown) => optionLabel(optionsOf(ent, key), v);
export const statusesOf = (ent: string) => entity(ent)?.statuses ?? [];

// ---------- Times and dates in words ----------

/** "4:30 to 5:30 pm", "11:30 am to 1 pm". */
export function timeRange(start: string, end?: string | null): string {
  if (!start) return "";
  if (!end) return formatTime(start);
  const a = formatTime(start);
  const b = formatTime(end);
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)} to ${b}` : `${a} to ${b}`;
}

/** 0.84 → "84%". */
export const pct = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? "" : `${Math.round(x * 100)}%`);

const sameYear = (d: string, today: string) => d.slice(0, 4) === today.slice(0, 4);

/** "30 Nov" this year, "14 Mar 2027" otherwise. */
export const shortDate = (d: string, today: string, weekday = false) => (d ? formatDate(d, { noYear: sameYear(d, today), weekday }) : "");

/** "Today", "Tomorrow", "Yesterday" or "Wed 2 Dec". */
export function dayWord(date: string, today: string): string {
  const n = daysBetween(today, date);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return shortDate(date, today, true);
}

/** "Today" → "today" for the middle of a sentence; "Wed 2 Dec" stays as it is. */
export const lower1 = (s: string) => (/^(Today|Tomorrow|Yesterday)\b/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** "Up to 4 songs" → "up to 4 songs", after a colon. */
export const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** "In 20 days", "Tomorrow", "Today", "3 days ago". */
export function countdown(date: string, today: string): string {
  const n = daysBetween(today, date);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n > 1) return n <= 60 ? `In ${n} days` : n <= 180 ? `In ${Math.round(n / 7)} weeks` : `In ${Math.round(n / 30)} months`;
  return n === -1 ? "Yesterday" : `${-n} days ago`;
}

/** "in 25 minutes", "in 3 hours", for a class later today. */
export function untilWords(start: string, now: LocalNow): string {
  const m = minutesOf(start) - minutesOf(now.time);
  if (m <= 1) return "starting now";
  if (m < 60) return `in ${m} minutes`;
  const h = Math.round(m / 60);
  return `in ${h === 1 ? "an hour" : `${h} hours`}`;
}

/** An age as people say it: "7", "Adult" for 18 and over, "" when unknown. */
export const ageText = (age: number | null | undefined) => (age === null || age === undefined ? "" : age >= 18 ? "Adult" : `${age}`);

/** "Age 7", "Adult" or "". */
export const ageLabel = (age: number | null | undefined) => (age === null || age === undefined ? "" : age >= 18 ? "Adult" : `Age ${age}`);

// ---------- Classes ----------

export type ClassState = "later" | "now" | "done" | "cancelled" | "holiday";

export const runs = (x: Pick<Session, "status">) => x.status === "on" || x.status === "changed";

/** Where a class stands by the clock. */
export function classState(x: Pick<Session, "status" | "date" | "start" | "end">, now: LocalNow): ClassState {
  if (x.status === "cancelled") return "cancelled";
  if (x.status === "holiday") return "holiday";
  if (x.date < now.date) return "done";
  if (x.date > now.date) return "later";
  const t = minutesOf(now.time);
  if (minutesOf(x.end) <= t) return "done";
  if (minutesOf(x.start) > t) return "later";
  return "now";
}

/** The roll call's address. */
export const rollTo = (batchId: string, date: string) => `/roll/${batchId}/${date}`;

/**
 * When the 9 am job (class_notices in worker/products/dance/jobs.ts) tells the
 * families about a change to a class on its own: it covers changes from that
 * day to two days ahead. "at 9 am tomorrow", or null when it can't any more
 * (the class is today and 9 am has gone, or the class starts before 9 am).
 */
export function autoNoticeWords(date: string, start: string, now: LocalNow): string | null {
  const first = minutesOf(now.time) < 9 * 60 ? now.date : addDays(now.date, 1);
  const twoBefore = addDays(date, -2);
  const run = twoBefore > first ? twoBefore : first;
  if (run > date || (run === date && minutesOf(start) <= 9 * 60)) return null;
  if (run === now.date) return "at 9 am today";
  if (run === addDays(now.date, 1)) return "at 9 am tomorrow";
  return "at 9 am two days before";
}

/** The wall-clock time where the studio is, kept up to date. */
export function useLocalNow(): LocalNow {
  const { tz } = useBoot();
  const [now, setNow] = useState(() => localNow(tz));
  useEffect(() => {
    const t = window.setInterval(() => setNow(localNow(tz)), 30_000);
    return () => window.clearInterval(t);
  }, [tz]);
  return now;
}

/**
 * Keeps the chosen tab in view when a tab bar is wider than a phone and
 * scrolls sideways (Fees?tab=plans would otherwise open with its tab out of
 * sight). Put the ref on an element around the Tabs. Only the tab bar
 * scrolls, never the page.
 */
export function useTabInView(value: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = ref.current?.querySelector<HTMLElement>('[role="tablist"]');
    const tab = list?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const left = tab.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;
    list.scrollLeft = Math.max(0, left - (list.clientWidth - tab.offsetWidth) / 2);
  }, [value]);
  return ref;
}

// ---------- Small pieces ----------

/** ", take its roll call or change it" (or " or change it"): what else choosing something does, for a sentence that starts with the first thing. */
export function orWords(xs: string[]): string {
  const ys = xs.filter(Boolean);
  if (!ys.length) return "";
  return ys.length === 1 ? ` or ${ys[0]}` : `, ${ys.slice(0, -1).join(", ")} or ${ys[ys.length - 1]}`;
}

const STATE_WORDS: Record<ClassState, [string, "neutral" | "warn" | "good" | "bad" | "info"]> = {
  later: ["Later", "neutral"],
  now: ["On now", "warn"],
  done: ["Done", "good"],
  cancelled: ["Cancelled", "bad"],
  holiday: ["Studio closed", "neutral"],
};

/** A class's state as a badge. */
export function StateBadge({ state }: { state: ClassState }) {
  const [label, tone] = STATE_WORDS[state];
  return (
    <Badge tone={tone} dot>
      {label}
    </Badge>
  );
}

/** How far a class's roll call got: "Roll call taken", "Roll call: 5 of 17", "Roll call to take", or nothing before the class. */
export function RollBadge({ marked, expected, state }: { marked: number; expected: number; state: ClassState }) {
  if (state === "cancelled" || state === "holiday") return null;
  if (expected > 0 && marked >= expected) return <Badge tone="good">Roll call taken</Badge>;
  if (marked > 0) return <Badge tone="warn">{`Roll call: ${marked} of ${expected}`}</Badge>;
  if (state === "done") return <Badge tone="warn">Roll call to take</Badge>;
  return null;
}

/** "3 places left", "1 place left" or "Full". */
export function placesWords(free: number): string {
  return free <= 0 ? "Full" : `${plural(free, "place")} left`;
}

export function Places({ free }: { free: number }) {
  return <span className="dn-places" data-full={free <= 0 || undefined}>{placesWords(free)}</span>;
}

/** A coloured dot for a style. */
export function StyleDot({ colour }: { colour: string }) {
  return <span className="dn-styledot" style={{ background: colour }} aria-hidden="true" />;
}

/** A yes/no question with what happens spelled out. */
export function Confirm({ open, onClose, title, children, confirmLabel, onConfirm, busy, danger }: { open: boolean; onClose: () => void; title: string; children: ReactNode; confirmLabel: string; onConfirm: () => void; busy?: boolean; danger?: boolean }) {
  return (
    <Dialog open={open} onClose={onClose} title={title} size="small">
      <div className="dialog__body">
        {children}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant={danger ? "danger" : "primary"} busy={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** A whole-number box that keeps what's typed while the value stays a number or null. */
export function NumberInput({ id, value, onChange, placeholder, describedBy, invalid, min, max }: { id: string; value: number | null | undefined; onChange: (v: number | null) => void; placeholder?: string; describedBy?: string; invalid?: boolean; min?: number; max?: number }) {
  const [text, setText] = useState(value === null || value === undefined ? "" : String(value));
  useEffect(() => {
    const n = text.trim() === "" ? null : Number(text);
    if ((value ?? null) !== n) setText(value === null || value === undefined ? "" : String(value));
    // Only when the value changes from outside.
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input
      id={id}
      inputMode="numeric"
      value={text}
      placeholder={placeholder}
      aria-describedby={describedBy}
      aria-invalid={invalid || (text.trim() !== "" && !/^\d+$/.test(text.trim())) || undefined}
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        if (t.trim() === "") return onChange(null);
        if (!/^\d+$/.test(t.trim())) return;
        let n = Number(t.trim());
        if (max !== undefined && n > max) n = max;
        if (min !== undefined && n < min) return;
        onChange(n);
      }}
    />
  );
}

/** A count beside a tab's name. */
export function Count({ n }: { n: number }) {
  return n ? <span className="dn-count">{n}</span> : null;
}

/** Stats in a row never leave one alone: 2, 3, 4, 6 or 8 of them. */
export function fitStats<T>(items: T[]): T[] {
  const allowed = [8, 6, 4, 3, 2];
  const n = allowed.find((a) => a <= items.length) ?? items.length;
  return items.slice(0, n);
}

/** A record's fields as the app reads them, for lists from the generic API. */
export type R<T> = Rec<T>;
