// Local dates and times. Each install runs in one time zone (TZ, default
// Asia/Kolkata), so appointments, due dates and run sheets are stored as
// wall-clock strings: YYYY-MM-DD and YYYY-MM-DDTHH:MM. Arithmetic is done on
// UTC dates so no daylight-saving or offset ever creeps in.

export const DEFAULT_TZ = "Asia/Kolkata";
export const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export interface LocalNow {
  date: string;
  time: string;
  /** YYYY-MM-DDTHH:MM */
  at: string;
  weekday: number;
  hour: number;
}

/** Now, as wall-clock time in a time zone. */
export function localNow(tz = DEFAULT_TZ, now = new Date()): LocalNow {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const time = `${parts.hour}:${parts.minute}`;
  return { date, time, at: `${date}T${time}`, weekday: weekdayOf(date), hour: Number(parts.hour) };
}

const toUtc = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`);
const fromUtc = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(date: string, n: number): string {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUtc(d);
}

export function addMonths(date: string, n: number): string {
  const d = toUtc(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return fromUtc(d);
}

export const weekdayOf = (date: string) => toUtc(date).getUTCDay();
export const weekdayKey = (date: string): Weekday => WEEKDAYS[weekdayOf(date)]!;
export const dayName = (date: string) => DAY_NAMES[weekdayOf(date)]!;
export const daysBetween = (a: string, b: string) => Math.round((toUtc(b).getTime() - toUtc(a).getTime()) / 86_400_000);

/** "14:30" → minutes after midnight. */
export const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
/** Minutes after midnight → "14:30". */
export const hhmm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
/** "2026-11-28T18:30" + 30 → "2026-11-28T19:00" (same day only). */
export const addMinutes = (at: string, n: number) => `${at.slice(0, 10)}T${hhmm(minutesOf(at.slice(11, 16)) + n)}`;

/** "18:30" → "6:30 pm". */
export function formatTime(t: string): string {
  const m = minutesOf(t.length > 5 ? t.slice(11, 16) : t);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

/** "2026-11-28" → "28 Nov 2026" (or "Sat 28 Nov" with { weekday, noYear }). */
export function formatDate(date: string | null | undefined, o: { weekday?: boolean; noYear?: boolean; long?: boolean } = {}): string {
  if (!date) return "";
  const d = toUtc(date);
  const month = (o.long ? MONTHS_LONG : MONTHS)[d.getUTCMonth()];
  const wd = o.weekday ? `${DAY_NAMES[d.getUTCDay()]!.slice(0, o.long ? 9 : 3)} ` : "";
  return `${wd}${d.getUTCDate()} ${month}${o.noYear ? "" : ` ${d.getUTCFullYear()}`}`;
}

/** "2026-10" → "October 2026". */
export const formatMonth = (ym: string) => `${MONTHS_LONG[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
export const monthOf = (date: string) => date.slice(0, 7);
export const prevMonth = (ym: string) => addMonths(`${ym}-01`, -1).slice(0, 7);
export const nextMonth = (ym: string) => addMonths(`${ym}-01`, 1).slice(0, 7);
export const lastDayOfMonth = (ym: string) => addDays(addMonths(`${ym}-01`, 1), -1);

/** Relative words for nearby days: "Today", "Tomorrow", "Yesterday", else the date. */
export function relativeDay(date: string, today: string): string {
  const n = daysBetween(today, date);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return formatDate(date, { weekday: true, noYear: date.slice(0, 4) === today.slice(0, 4) });
}

/** India's financial year (April to March) for a date: "26-27". */
export function fyOf(date: string): string {
  const y = Number(date.slice(0, 4));
  const start = Number(date.slice(5, 7)) >= 4 ? y : y - 1;
  return `${String(start).slice(2)}-${String(start + 1).slice(2)}`;
}
/** "2026-27" style label for a financial year starting in April of `startYear`. */
export const fyLabel = (startYear: number) => `${startYear}–${String(startYear + 1).slice(2)}`;
export const fyStart = (date: string) => `${Number(date.slice(5, 7)) >= 4 ? date.slice(0, 4) : Number(date.slice(0, 4)) - 1}-04-01`;

/** "28-10-2026" (as the GST portal writes dates) → "2026-10-28". */
export function fromDmy(s: string): string | null {
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(s.trim());
  if (!m) return null;
  const year = m[3]!.length === 2 ? `20${m[3]}` : m[3]!;
  const out = `${year}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  const d = new Date(`${out}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== out ? null : out;
}

/** Monday of the week containing `date`. */
export const weekStart = (date: string) => addDays(date, -((weekdayOf(date) + 6) % 7));
