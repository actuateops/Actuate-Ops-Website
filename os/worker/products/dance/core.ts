// Dance OS's core: the studio's settings (rooms, styles and levels, hours,
// holidays, the make-up rule, fees, instructor pay, choreography packages,
// private and hire rates), the shapes of its records, and the sessions.
//
// Sessions aren't stored: each batch repeats weekly on its days and times,
// and a session is that batch on one date, less the studio's holidays and
// one-off class changes (cancelled, another instructor, a new time or
// room). Free places on a date are the batch's places less its students,
// the free trials and the make-up classes booked for that date.

import type { Rec } from "../../../shared/schema.ts";
import { addDays, addMonths, daysBetween, formatDate, formatTime, lastDayOfMonth, minutesOf, weekdayKey, WEEKDAYS, type LocalNow, type Weekday } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import type { Hours } from "../../../shared/slots.ts";
import { createRec, getRec, getSetting, listAll, setSetting } from "../../db.ts";
import { nowOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad } from "../../http.ts";
import { firstName } from "../../settings.ts";
import type { Inv } from "../../billing.ts";

// ---------- Records ----------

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

export interface Slot {
  id: string;
  day: Weekday;
  start: string;
  end: string;
}

export interface Batch {
  name: string;
  style: string;
  level: string;
  age_min: number | null;
  age_max: number | null;
  instructor_id: string;
  instructor_name: string;
  room: string;
  slots: Slot[];
  capacity: number;
  plan_id: string;
  plan_name: string;
  about: string;
  online_trials: boolean;
  starts_on: string;
  ends_on: string;
  status: string;
}

export interface Change {
  batch_id: string;
  batch_name: string;
  date: string;
  kind: "cancelled" | "cover" | "moved";
  cover_id: string;
  cover_name: string;
  start: string;
  end: string;
  room: string;
  reason: string;
  notified_at: string;
}

export interface Att {
  batch_id: string;
  batch_name: string;
  date: string;
  student_id: string;
  student_name: string;
  makeup_for: string;
  credit_until: string;
  used_by: string;
  note: string;
  marked_by: string;
  marked_at: string;
  status: string;
}

export interface Plan {
  name: string;
  kind: "monthly" | "quarterly" | "pack" | "dropin" | "trial";
  price: number;
  classes_per_week: number | null;
  months: number | null;
  classes: number | null;
  valid_days: number | null;
  styles: string[];
  audience: "any" | "kids" | "adults";
  sibling: boolean;
  online: boolean;
  about: string;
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
  pay_basis: "default" | "per_class" | "share" | "none";
  per_class: number | null;
  share_pct: number | null;
  on_site: boolean;
  status: string;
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

export interface Show {
  name: string;
  kind: string;
  date: string;
  time: string;
  venue: string;
  address: string;
  costume_fee: number | null;
  rehearsals: Rehearsal[];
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

export interface ShowEntry {
  show_id: string;
  item_id: string;
  item_name: string;
  student_id: string;
  student_name: string;
  costume_fee: number | null;
  invoice_id: string;
  status: string;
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
  schedule: ChoreoSession[];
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

// ---------- Settings ("dance") ----------

export interface Room {
  id: string;
  name: string;
  about: string;
  capacity: number;
  /** Paise an hour. */
  hire_rate: number;
}

export interface Style {
  id: string;
  label: string;
  classical: boolean;
}

export interface Level {
  id: string;
  label: string;
}

export interface Holiday {
  date: string;
  /** The last day closed (the same as date for one day). */
  end: string;
  name: string;
}

export interface Package {
  id: string;
  name: string;
  kind: "sangeet" | "first_dance" | "wedding" | "other";
  songs: number;
  sessions: number;
  price: number;
  about: string;
}

export interface DanceSettings {
  rooms: Room[];
  styles: Style[];
  levels: Level[];
  hours: Hours;
  holidays: Holiday[];
  makeup: {
    enabled: boolean;
    /** "month": by the end of the missed class's month; "30_days": within 30 days of it. */
    window: "month" | "30_days";
    /** An absence without notice earns a make-up too. */
    absent_earns: boolean;
    /** Years outside a batch's age range still allowed for a make-up there. */
    age_leeway: number;
    /** At most this many make-ups a month for one student. */
    per_month: number;
  };
  fees: {
    /** Monthly invoices are made on this day of the month. */
    invoice_day: number;
    /** And due by this day. */
    due_day: number;
    /** Reminders this many days after the due date. */
    reminders: number[];
    /** The registration fee for a new student, in paise. */
    registration: number;
    registration_note: string;
    sibling_pct: number;
    /** GST % on fees (0 when the studio isn't registered or the fees are exempt). */
    tax: number;
    hsn: string;
  };
  payouts: {
    basis: "per_class" | "share";
    /** Paise a class. */
    per_class: number;
    share_pct: number;
    /** Private lessons and choreography sessions count as classes. */
    extras: boolean;
  };
  choreo: { packages: Package[]; extra_song: number; extra_session: number; note: string };
  /** A private lesson, paise an hour. */
  private_rate: number;
  trials: { online: boolean };
  birthdays: boolean;
}

const WEEK_HOURS = (from: string, to: string): Hours => ({ mon: [[from, to]], tue: [[from, to]], wed: [[from, to]], thu: [[from, to]], fri: [[from, to]], sat: [[from, to]], sun: [] });

export const DEFAULT_DANCE: DanceSettings = {
  rooms: [{ id: "main", name: "Main studio", about: "", capacity: 25, hire_rate: 100_000 }],
  styles: [
    { id: "bollywood", label: "Bollywood", classical: false },
    { id: "bharatanatyam", label: "Bharatanatyam", classical: true },
    { id: "kathak", label: "Kathak", classical: true },
    { id: "hip_hop", label: "Hip-hop", classical: false },
    { id: "contemporary", label: "Contemporary", classical: false },
    { id: "salsa", label: "Salsa", classical: false },
    { id: "dance_fitness", label: "Dance fitness", classical: false },
  ],
  levels: [
    { id: "beginners", label: "Beginners" },
    { id: "intermediate", label: "Intermediate" },
    { id: "advanced", label: "Advanced" },
    { id: "open", label: "All levels" },
  ],
  hours: WEEK_HOURS("07:00", "21:00"),
  holidays: [],
  makeup: { enabled: true, window: "month", absent_earns: true, age_leeway: 1, per_month: 4 },
  fees: { invoice_day: 1, due_day: 5, reminders: [1, 7], registration: 100_000, registration_note: "", sibling_pct: 10, tax: 0, hsn: "" },
  payouts: { basis: "per_class", per_class: 80_000, share_pct: 40, extras: true },
  choreo: {
    packages: [
      { id: "sangeet", name: "Sangeet", kind: "sangeet", songs: 4, sessions: 6, price: 2_500_000, about: "Up to 4 songs and 6 sessions, at your home or the studio" },
      { id: "first_dance", name: "Couple's first dance", kind: "first_dance", songs: 1, sessions: 4, price: 1_200_000, about: "One song and 4 sessions, at your home or the studio" },
    ],
    extra_song: 500_000,
    extra_session: 300_000,
    note: "",
  },
  private_rate: 150_000,
  trials: { online: true },
  birthdays: true,
};

export const danceSettings = (env: Env) => getSetting<DanceSettings>(env.DB, "dance", DEFAULT_DANCE);

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 30);
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const text = (v: unknown, max: number, label: string, required = false) => {
  const s = typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim() : "";
  if (required && !s) throw bad(`${label} is needed.`);
  if (s.length > max) throw bad(`${label} is too long (${max} characters at most).`);
  return s;
};
const int = (v: unknown, lo: number, hi: number, label: string, fallback?: number) => {
  if ((v === undefined || v === null || v === "") && fallback !== undefined) return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw bad(`${label} must be a whole number from ${lo} to ${hi}.`);
  return n;
};
const paise = (v: unknown, label: string, fallback?: number) => int(v, 0, 1e10, `${label} (in paise)`, fallback);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const list = (v: unknown, max: number, label: string): unknown[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw bad(`${label} must be a list.`);
  if (v.length > max) throw bad(`${label}: ${max} at most.`);
  return v;
};

/** The "dance" setting as the owner saves it: cleaned, or refused with the reason. Styles and rooms still used by a batch can't be removed. */
export async function cleanDanceSettings(env: Env, v: Record<string, unknown>): Promise<DanceSettings> {
  const cur = await danceSettings(env);
  const pick = <K extends keyof DanceSettings>(k: K): unknown => (k in v ? v[k] : cur[k]);
  const ids = new Set<string>();
  const uniq = (id: string, label: string) => {
    if (ids.has(id)) throw bad(`${label} "${id}" is there twice.`);
    ids.add(id);
    return id;
  };
  const rooms = list(pick("rooms"), 12, "Rooms").map((x) => {
    const o = obj(x);
    const name = text(o.name, 40, "A room's name", true);
    return { id: uniq(text(o.id, 30, "A room's id") || slug(name), "The room"), name, about: text(o.about, 120, "A room's description"), capacity: int(o.capacity, 1, 500, "A room's capacity", 20), hire_rate: paise(o.hire_rate, "A room's hire rate", 0) };
  });
  if (!rooms.length) throw bad("Add at least one room.");
  ids.clear();
  const styles = list(pick("styles"), 30, "Styles").map((x) => {
    const o = obj(x);
    const label = text(o.label, 40, "A style's name", true);
    return { id: uniq(text(o.id, 30, "A style's id") || slug(label), "The style"), label, classical: o.classical === true };
  });
  if (!styles.length) throw bad("Add at least one style.");
  ids.clear();
  const levels = list(pick("levels"), 12, "Levels").map((x) => {
    const o = obj(x);
    const label = text(o.label, 40, "A level's name", true);
    return { id: uniq(text(o.id, 30, "A level's id") || slug(label), "The level"), label };
  });
  const hoursIn = obj(pick("hours"));
  const hours: Hours = {};
  for (const d of WEEKDAYS) {
    hours[d] = list(hoursIn[d], 4, "Opening hours").map((p) => {
      const [a, b] = Array.isArray(p) ? p : [];
      if (!TIME_RE.test(String(a)) || !TIME_RE.test(String(b)) || String(a) >= String(b)) throw bad("Opening hours must be times like 07:00 to 21:30, the first before the second.");
      return [String(a), String(b)] as [string, string];
    });
  }
  const holidays = list(pick("holidays"), 100, "Holidays")
    .map((x) => {
      const o = obj(x);
      const date = String(o.date ?? "");
      const end = o.end ? String(o.end) : date;
      if (!DATE_RE.test(date) || !DATE_RE.test(end) || end < date) throw bad("Each holiday needs a date (and an end date on or after it).");
      return { date, end, name: text(o.name, 80, "A holiday's name", true) };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  const mk = obj(pick("makeup"));
  const makeup: DanceSettings["makeup"] = { enabled: mk.enabled !== false, window: mk.window === "30_days" ? "30_days" : "month", absent_earns: mk.absent_earns !== false, age_leeway: int(mk.age_leeway, 0, 10, "The age leeway for make-ups", 1), per_month: int(mk.per_month, 0, 31, "Make-ups a month", 4) };
  const f = obj(pick("fees"));
  const reminders = [...new Set(list(f.reminders, 5, "Fee reminders").map((d) => int(d, 1, 60, "Days after the due date")))].sort((a, b) => a - b);
  const fees: DanceSettings["fees"] = {
    invoice_day: int(f.invoice_day, 1, 28, "The fee day", 1),
    due_day: int(f.due_day, 1, 28, "The due day", 5),
    reminders,
    registration: paise(f.registration, "The registration fee", 0),
    registration_note: text(f.registration_note, 120, "The registration note"),
    sibling_pct: int(f.sibling_pct, 0, 100, "The sibling discount", 10),
    tax: int(f.tax, 0, 28, "GST on fees", 0),
    hsn: text(f.hsn, 12, "The SAC code"),
  };
  const p = obj(pick("payouts"));
  const payouts: DanceSettings["payouts"] = { basis: p.basis === "share" ? "share" : "per_class", per_class: paise(p.per_class, "Pay per class", 0), share_pct: int(p.share_pct, 0, 100, "The share of fees", 40), extras: p.extras !== false };
  const ch = obj(pick("choreo"));
  ids.clear();
  const packages = list(ch.packages, 8, "Choreography packages").map((x) => {
    const o = obj(x);
    const name = text(o.name, 60, "A package's name", true);
    const kind = ["sangeet", "first_dance", "wedding", "other"].includes(String(o.kind)) ? (String(o.kind) as Package["kind"]) : "other";
    return { id: uniq(text(o.id, 30, "A package's id") || slug(name), "The package"), name, kind, songs: int(o.songs, 0, 50, "A package's songs", 1), sessions: int(o.sessions, 0, 100, "A package's sessions", 1), price: paise(o.price, "A package's price"), about: text(o.about, 160, "A package's description") };
  });
  const choreo = { packages, extra_song: paise(ch.extra_song, "An extra song", 0), extra_session: paise(ch.extra_session, "An extra session", 0), note: text(ch.note, 300, "The choreography note") };
  const out: DanceSettings = {
    rooms,
    styles,
    levels,
    hours,
    holidays,
    makeup,
    fees,
    payouts,
    choreo,
    private_rate: paise(pick("private_rate"), "The private lesson rate", 0),
    trials: { online: obj(pick("trials")).online !== false },
    birthdays: pick("birthdays") !== false,
  };
  // Nothing a batch uses can disappear.
  const batches = await listAll<Batch>(env.DB, "batch", { notStatus: ["closed"] });
  for (const b of batches) {
    if (!out.styles.some((s) => s.id === b.data.style)) throw bad(`${b.data.name} is taught as "${b.data.style}". Keep that style, or change the batch first.`);
    if (!out.rooms.some((r) => r.id === b.data.room)) throw bad(`${b.data.name} is in the room "${b.data.room}". Keep that room, or move the batch first.`);
    if (b.data.level && out.levels.length && !out.levels.some((l) => l.id === b.data.level)) throw bad(`${b.data.name} is at the level "${b.data.level}". Keep that level, or change the batch first.`);
  }
  return out;
}

// ---------- Words ----------

const DAY_SHORT: Record<Weekday, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
export const DAY_LONG: Record<Weekday, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
export const DAY_HI: Record<Weekday, string> = { mon: "सोमवार", tue: "मंगलवार", wed: "बुधवार", thu: "गुरुवार", fri: "शुक्रवार", sat: "शनिवार", sun: "रविवार" };
const ORDER: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export const andList = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
export const orList = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}`);
export const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "4:30 to 5:30 pm", "10 to 11:30 am", "11:30 am to 1 pm". */
export function timeRange(start: string, end: string): string {
  const a = formatTime(start);
  const b = formatTime(end);
  const half = (x: string) => x.slice(-2);
  return half(a) === half(b) ? `${a.slice(0, -3)} to ${b}` : `${a} to ${b}`;
}

/** "Mon and Wed" (or "Mon, Wed and Fri"). */
export const daysLabel = (days: Weekday[], long = false) => andList(ORDER.filter((d) => days.includes(d)).map((d) => (long ? DAY_LONG[d] : DAY_SHORT[d])));

const sortSlots = (slots: Slot[]) => [...slots].sort((a, b) => ORDER.indexOf(a.day) - ORDER.indexOf(b.day) || a.start.localeCompare(b.start));

/** Slots grouped by their times: [[["mon","wed"], "16:30", "17:30"]]. */
function slotGroups(slots: Slot[]): { days: Weekday[]; start: string; end: string }[] {
  const out: { days: Weekday[]; start: string; end: string }[] = [];
  for (const s of sortSlots(slots)) {
    const g = out.find((x) => x.start === s.start && x.end === s.end);
    if (g) g.days.push(s.day);
    else out.push({ days: [s.day], start: s.start, end: s.end });
  }
  return out;
}

/** "Mon and Wed, 4:30 to 5:30 pm", or "Tue and Thu 7 to 8 pm, and Sat 10 to 11:30 am". */
export function whenLabel(slots: Slot[]): string {
  const g = slotGroups(slots);
  if (!g.length) return "";
  if (g.length === 1) return `${daysLabel(g[0]!.days)}, ${timeRange(g[0]!.start, g[0]!.end)}`;
  return andList(g.map((x) => `${daysLabel(x.days)} ${timeRange(x.start, x.end)}`));
}

/** "Mon, Wed 4:30 pm" or "Tue, Thu 7 pm; Sat 10 am". */
export const shortLabel = (slots: Slot[]) =>
  slotGroups(slots)
    .map((x) => `${ORDER.filter((d) => x.days.includes(d)).map((d) => DAY_SHORT[d]).join(", ")} ${formatTime(x.start)}`)
    .join("; ");

/** "6 to 9 years", "7 and up", "Adults", "All ages". */
export function agesLabel(b: Pick<Batch, "age_min" | "age_max">): string {
  const lo = b.age_min ?? null;
  const hi = b.age_max ?? null;
  if (lo !== null && hi !== null) return `${lo} to ${hi} years`;
  if (lo !== null) return lo >= 18 ? "Adults" : `${lo} and up`;
  if (hi !== null) return `Up to ${hi} years`;
  return "All ages";
}

export const styleLabel = (s: DanceSettings, id: string) => s.styles.find((x) => x.id === id)?.label ?? id;
export const levelLabel = (s: DanceSettings, id: string) => s.levels.find((x) => x.id === id)?.label ?? id;
export const roomOf = (s: DanceSettings, id: string): Room => s.rooms.find((r) => r.id === id) ?? { id, name: id, about: "", capacity: 0, hire_rate: 0 };
export const isClassical = (s: DanceSettings, id: string) => s.styles.find((x) => x.id === id)?.classical === true;

/** "Mon 30 Nov, 4:30 pm", or "Today, 7 pm" and "Tomorrow, 9 am". */
export function sessionLabel(date: string, start: string, today: string): string {
  const n = daysBetween(today, date);
  const day = n === 0 ? "Today" : n === 1 ? "Tomorrow" : formatDate(date, { weekday: true, noYear: date.slice(0, 4) === today.slice(0, 4) });
  return `${day}, ${formatTime(start)}`;
}

/** "Mon 30 Nov" or "today"/"tomorrow", as part of a sentence. */
export function dayWords(date: string, today: string, lang: "en" | "hi" = "en"): string {
  const n = daysBetween(today, date);
  if (lang === "hi") return n === 0 ? "आज" : n === 1 ? "कल" : `${DAY_HI[weekdayKey(date)]} ${Number(date.slice(8, 10))} ${formatDate(date, { noYear: true }).split(" ")[1]}`;
  return n === 0 ? "today" : n === 1 ? "tomorrow" : formatDate(date, { weekday: true, noYear: date.slice(0, 4) === today.slice(0, 4) });
}

/** A time in Hindi words: "शाम 4:30 बजे". */
export function timeHi(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2));
  const mm = hhmm.slice(3, 5);
  const part = h < 12 ? "सुबह" : h < 16 ? "दोपहर" : h < 20 ? "शाम" : "रात";
  return `${part} ${h % 12 || 12}${mm === "00" ? "" : `:${mm}`} बजे`;
}

export const timeIn = (hhmm: string, lang: "en" | "hi") => (lang === "hi" ? timeHi(hhmm) : formatTime(hhmm));

/** "Monday to Saturday, 7 am to 9:30 pm; Sunday, 9 am to 1 pm". */
export function hoursWords(hours: Hours): string {
  const text = (d: Weekday) => (hours[d] ?? []).map(([a, b]) => timeRange(a, b)).join(" and ");
  const groups: { from: Weekday; to: Weekday; text: string }[] = [];
  for (const d of ORDER) {
    const t = text(d);
    const last = groups[groups.length - 1];
    if (last && last.text === t) last.to = d;
    else groups.push({ from: d, to: d, text: t });
  }
  return groups
    .filter((g) => g.text)
    .map((g) => `${g.from === g.to ? DAY_LONG[g.from] : `${DAY_LONG[g.from]} to ${DAY_LONG[g.to]}`}, ${g.text}`)
    .join("; ");
}

// ---------- People ----------

/** Age in whole years on a date, from the date of birth (or the age on the record). */
export function ageOf(st: Pick<Student, "dob" | "age">, today: string): number | null {
  if (st.dob && DATE_RE.test(st.dob)) {
    let a = Number(today.slice(0, 4)) - Number(st.dob.slice(0, 4));
    if (today.slice(5) < st.dob.slice(5)) a--;
    return a >= 0 ? a : null;
  }
  return typeof st.age === "number" ? st.age : null;
}

/** Under 18 (or no age known but a guardian named): their contact is the guardian. */
export function isMinor(st: Pick<Student, "dob" | "age" | "guardian_name">, today: string): boolean {
  const a = ageOf(st, today);
  return a !== null ? a < 18 : !!st.guardian_name;
}

/** Who messages about a student go to, and how they're greeted. */
export function contactOf(st: Student, today: string): { name: string; first: string; phone: string; minor: boolean; learner: string } {
  const minor = isMinor(st, today);
  const name = minor && st.guardian_name ? st.guardian_name : st.name;
  return { name, first: firstName(name), phone: st.phone, minor, learner: firstName(st.name) };
}

/** "Diya's" for a child (the message goes to her parent), "your" for an adult. */
export const whoseOf = (st: Student, today: string, lang: "en" | "hi" = "en") => (isMinor(st, today) ? (lang === "hi" ? `${firstName(st.name)} की` : `${firstName(st.name)}'s`) : lang === "hi" ? "आपकी" : "your");

/** The students a phone number is the contact for (a family's children share one), oldest record first. */
export async function studentsByPhone(env: Env, phone: string): Promise<Rec<Student>[]> {
  const rows = await env.DB.prepare("SELECT id FROM records WHERE entity = 'student' AND deleted_at IS NULL AND (status IS NULL OR status != 'left') AND json_extract(data, '$.phone') = ? ORDER BY created_at, id LIMIT 8")
    .bind(phone)
    .all<{ id: string }>();
  return rows.results.length ? listAll<Student>(env.DB, "student", { ids: rows.results.map((r) => r.id), sort: "title" }) : [];
}

export const batchesOf = (st: Student): string[] => (Array.isArray(st.batches) ? st.batches.filter((x): x is string => typeof x === "string") : []);
export const isMember = (st: Rec<Student>, batchId: string) => ["active", "trial"].includes(st.data.status) && batchesOf(st.data).includes(batchId);

// ---------- The world: what sessions are made from ----------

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
  /** Who teaches it (another instructor when covered). */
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
}

export interface World {
  env: Env;
  s: DanceSettings;
  now: LocalNow;
  today: string;
  /** The dates its sessions are right for (class changes, trials and make-ups are read for these). */
  from: string;
  to: string;
  batches: Rec<Batch>[];
  instructors: Rec<Instructor>[];
  plans: Rec<Plan>[];
  students: Rec<Student>[];
  /** Batch id → its active and trial students. */
  members: Map<string, Rec<Student>[]>;
  changes: Rec<Change>[];
  trials: Rec<Trial>[];
  /** Make-up classes booked (or attended) in the range, and from the start of the month before it, so a student's make-ups this month count towards the monthly limit. */
  makeups: Rec<Att>[];
}

/** Everything sessions between two dates need, read once. */
export async function worldOf(env: Env, from: string, to: string): Promise<World> {
  const makeupsFrom = `${addMonths(`${from.slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
  const [s, batches, instructors, plans, students, changes, trials, makeups] = await Promise.all([
    danceSettings(env),
    listAll<Batch>(env.DB, "batch", { sort: "title" }),
    listAll<Instructor>(env.DB, "instructor", { sort: "title" }),
    listAll<Plan>(env.DB, "fee_plan", { sort: "title" }),
    listAll<Student>(env.DB, "student", { notStatus: ["left"], sort: "title" }),
    listAll<Change>(env.DB, "class_change", { from, to, sort: "day" }),
    listAll<Trial>(env.DB, "trial", { from, to, status: ["booked", "attended", "no_show"], sort: "day" }),
    env.DB.prepare("SELECT id FROM records WHERE entity = 'attendance' AND deleted_at IS NULL AND day >= ? AND day <= ? AND status IN ('booked', 'makeup') AND json_extract(data, '$.makeup_for') != ''")
      .bind(makeupsFrom, to)
      .all<{ id: string }>()
      .then((r) => (r.results.length ? listAll<Att>(env.DB, "attendance", { ids: r.results.map((x) => x.id) }) : [])),
  ]);
  const members = new Map<string, Rec<Student>[]>();
  for (const st of students) {
    if (!["active", "trial"].includes(st.data.status)) continue;
    for (const b of batchesOf(st.data)) members.set(b, [...(members.get(b) ?? []), st]);
  }
  const now = nowOf(env);
  return { env, s, now, today: now.date, from, to, batches, instructors, plans, students, members, changes, trials, makeups };
}

export const holidayOn = (s: DanceSettings, date: string): Holiday | null => s.holidays.find((h) => h.date <= date && date <= (h.end || h.date)) ?? null;
export const instructorName = (w: World, id: string) => w.instructors.find((i) => i.id === id)?.data.name ?? "";

/** The batch's sessions on one date (none when it doesn't meet that day). */
function sessionsOn(w: World, b: Rec<Batch>, date: string): Session[] {
  if (b.data.status !== "open") return [];
  if (b.data.starts_on && date < b.data.starts_on) return [];
  if (b.data.ends_on && date > b.data.ends_on) return [];
  const wd = weekdayKey(date);
  const out: Session[] = [];
  const holiday = holidayOn(w.s, date);
  for (const slot of (b.data.slots ?? []).filter((x) => x.day === wd)) {
    const change = w.changes.find((c) => c.data.batch_id === b.id && c.data.date === date);
    const enrolled = (w.members.get(b.id) ?? []).filter((st) => !st.data.start_date || st.data.start_date <= date).length;
    const trials = w.trials.filter((t) => t.data.batch_id === b.id && t.data.date === date && t.data.status === "booked").length;
    const makeups = w.makeups.filter((m) => m.data.batch_id === b.id && m.data.date === date).length;
    const room = change?.data.kind === "moved" && change.data.room ? change.data.room : b.data.room;
    const cover = change?.data.kind === "cover" && change.data.cover_id ? change.data.cover_id : null;
    const start = change?.data.kind === "moved" && change.data.start ? change.data.start : slot.start;
    const end = change?.data.kind === "moved" && change.data.end ? change.data.end : slot.end;
    const status: Session["status"] = holiday ? "holiday" : change?.data.kind === "cancelled" ? "cancelled" : change ? "changed" : "on";
    const note = holiday ? holiday.name : change?.data.kind === "cancelled" ? change.data.reason : change?.data.kind === "cover" ? `Taken by ${instructorName(w, cover!)}${change.data.reason ? `: ${change.data.reason}` : ""}` : change ? `${start !== slot.start ? `At ${timeRange(start, end)}` : ""}${room !== b.data.room ? `${start !== slot.start ? ", in" : "In"} ${roomOf(w.s, room).name}` : ""}` : "";
    out.push({
      batch_id: b.id,
      batch: b.data.name,
      style: b.data.style,
      level: b.data.level,
      date,
      start,
      end,
      room,
      room_name: roomOf(w.s, room).name,
      instructor_id: cover ?? b.data.instructor_id,
      instructor: instructorName(w, cover ?? b.data.instructor_id) || b.data.instructor_name,
      batch_instructor_id: b.data.instructor_id,
      status,
      note,
      change_id: change?.id ?? null,
      capacity: b.data.capacity,
      enrolled,
      trials,
      makeups,
      free: Math.max(0, b.data.capacity - enrolled - trials - makeups),
      age_min: b.data.age_min,
      age_max: b.data.age_max,
    });
  }
  return out;
}

/** Every session from one date to another, in time order. */
export function sessionsOf(w: World, from: string, to: string, o: { batch?: string; instructor?: string } = {}): Session[] {
  const out: Session[] = [];
  const batches = w.batches.filter((b) => !o.batch || b.id === o.batch);
  for (let d = from; d <= to; d = addDays(d, 1)) for (const b of batches) out.push(...sessionsOn(w, b, d));
  return out.filter((x) => !o.instructor || x.instructor_id === o.instructor || x.batch_instructor_id === o.instructor).sort((a, b) => `${a.date}${a.start}${a.batch}`.localeCompare(`${b.date}${b.start}${b.batch}`));
}

/** One session (a 404-style null when the batch doesn't meet that day). */
export function sessionAt(w: World, batchId: string, date: string): Session | null {
  const b = w.batches.find((x) => x.id === batchId);
  return b ? (sessionsOn(w, b, date)[0] ?? null) : null;
}

/** Whether a session is still to come (today's counts until it starts). */
export const upcoming = (x: Pick<Session, "date" | "start">, now: LocalNow) => x.date > now.date || (x.date === now.date && minutesOf(x.start) > minutesOf(now.time));
export const finished = (x: Pick<Session, "date" | "end">, now: LocalNow) => x.date < now.date || (x.date === now.date && minutesOf(x.end) <= minutesOf(now.time));
export const runs = (x: Pick<Session, "status">) => x.status === "on" || x.status === "changed";

/** The last day a class missed on `date` can be made up. */
export const makeupBy = (s: DanceSettings, date: string) => (s.makeup.window === "30_days" ? addDays(date, 30) : lastDayOfMonth(date.slice(0, 7)));

/** Does a student of this age suit the batch (with the make-up leeway when asked)? */
export function ageFits(b: Pick<Batch, "age_min" | "age_max">, age: number | null, leeway = 0): boolean {
  if (age === null) return true;
  return (b.age_min === null || age >= b.age_min - leeway) && (b.age_max === null || age <= b.age_max + leeway);
}

// ---------- Money ----------

export const rupees = (paise: number) => money(paise);
/** "₹3,000 a month", "₹4,000 for 10 classes, valid 3 months", "₹500 a class", "Free". */
export function planLabel(p: Plan): string {
  if (p.kind === "trial" || p.price === 0) return "Free";
  if (p.kind === "monthly") return `${money(p.price)} a month`;
  if (p.kind === "quarterly") return `${money(p.price)} for ${p.months ?? 3} months`;
  if (p.kind === "pack") {
    const months = p.valid_days ? Math.round(p.valid_days / 30) : null;
    return `${money(p.price)} for ${p.classes ?? 10} classes${months ? `, valid ${months === 1 ? "a month" : `${months} months`}` : ""}`;
  }
  return `${money(p.price)} a class`;
}

/** An invoice to a student's family: billed to the parent for a child, numbered when issued. */
export async function studentInvoice(
  env: Env,
  st: Rec<Student>,
  o: { items: { desc: string; qty?: number; rate: number }[]; date: string; due: string; discount?: number; notes?: string; link_id?: string; status?: "issued" | "draft"; by: string | null },
): Promise<Rec<Inv>> {
  const s = await danceSettings(env);
  const c = contactOf(st.data, o.date);
  return createRec<Inv>(
    env.DB,
    "invoice",
    {
      party_entity: "student",
      party_id: st.id,
      party_name: c.name,
      party_phone: st.data.phone,
      link_id: o.link_id ?? "",
      date: o.date,
      due_date: o.due < o.date ? o.date : o.due,
      items: o.items.map((i) => ({ desc: i.desc.slice(0, 200), hsn: s.fees.hsn, qty: i.qty ?? 1, rate: i.rate, tax: s.fees.tax })),
      discount: o.discount ?? 0,
      notes: o.notes ?? "",
      status: o.status ?? "issued",
    },
    { user: o.by, today: o.date },
  );
}

/** An invoice to someone who isn't a student (a choreography customer, a studio hire). */
export async function otherInvoice(env: Env, o: { entity: string; id: string; name: string; phone: string; items: { desc: string; qty?: number; rate: number }[]; date: string; due: string; notes?: string; by: string | null; tax?: number }): Promise<Rec<Inv>> {
  const s = await danceSettings(env);
  return createRec<Inv>(
    env.DB,
    "invoice",
    { party_entity: o.entity, party_id: o.id, party_name: o.name, party_phone: o.phone, link_id: o.id, date: o.date, due_date: o.due < o.date ? o.date : o.due, items: o.items.map((i) => ({ desc: i.desc.slice(0, 200), hsn: s.fees.hsn, qty: i.qty ?? 1, rate: i.rate, tax: o.tax ?? s.fees.tax })), discount: 0, notes: o.notes ?? "", status: "issued" },
    { user: o.by, today: o.date },
  );
}

/** The month after a YYYY-MM. */
export const nextYm = (ym: string) => addMonths(`${ym}-01`, 1).slice(0, 7);
export const pad2 = (n: number) => String(n).padStart(2, "0");

/** Reads one record or null, of one kind. */
export const recOf = <T>(env: Env, id: string | null | undefined, entity: string) => (id ? getRec<T>(env.DB, id, entity) : Promise.resolve(null));

/** A small log of what jobs have sent (key → date), so a re-run never sends twice. Entries go after 90 days. */
export async function sentLog(env: Env): Promise<{ has: (key: string) => boolean; add: (key: string) => void; save: () => Promise<void> }> {
  const log = await getSetting<Record<string, string>>(env.DB, "dance_sent", {});
  const today = nowOf(env).date;
  let changed = false;
  for (const [k, d] of Object.entries(log)) if (daysBetween(d, today) > 90) (delete log[k], (changed = true));
  return {
    has: (key) => key in log,
    add: (key) => {
      log[key] = today;
      changed = true;
    },
    save: async () => {
      if (changed) await setSetting(env.DB, "dance_sent", log);
    },
  };
}
