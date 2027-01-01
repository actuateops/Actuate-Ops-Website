// The board's Timeline and Calendar views, laid out by pure functions (no
// React, no DOM) so test/studio/views.test.ts can check them:
// - timelineLayout(): the day range, month and week headers, a bar per
//   dated item from its start to its due date, grouped by stage, the
//   Today line's position and the items with no dates;
// - monthGrid() and placeOnDays(): a month as weeks from Monday to Sunday,
//   and each day's items with how many more there are than fit.
// Dates are "YYYY-MM-DD" strings, worked out in UTC so time zones never
// shift a day.
import { daysBetween, shortDay } from "../ui/logic.ts";
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const utc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
/** The day n days after d (before it when n is negative). */
export const addDays = (d: string, n: number): string => iso(utc(d) + n * 86_400_000);
/** 0 for Monday to 6 for Sunday. */
export const weekdayOf = (d: string): number => (new Date(utc(d)).getUTCDay() + 6) % 7;
/** The Monday on or before d. */
export const mondayOf = (d: string): string => addDays(d, -weekdayOf(d));
/** The Sunday on or after d. */
export const sundayOf = (d: string): string => addDays(d, 6 - weekdayOf(d));
export const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysIn = (y: number, m: number) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!;
/** "2027-01" for any day in January 2027. */
export const monthOf = (d: string): string => d.slice(0, 7);
const firstOf = (month: string) => `${month}-01`;
const lastOf = (month: string) => `${month}-${String(daysIn(+month.slice(0, 4), +month.slice(5, 7))).padStart(2, "0")}`;
/** The month n months after "YYYY-MM". */
export function shiftMonth(month: string, n: number): string {
  const i = +month.slice(0, 4) * 12 + (+month.slice(5, 7) - 1) + n;
  return `${String(Math.floor(i / 12)).padStart(4, "0")}-${String((i % 12) + 1).padStart(2, "0")}`;
}
/** "January 2027". */
export const monthLabel = (month: string): string => `${MONTH_NAMES[+month.slice(5, 7) - 1]} ${month.slice(0, 4)}`;
// ---------- Timeline ----------
export type Zoom = "week" | "month";
/** Pixels per day: Week shows each day with its date, Month shows whole months. */
export const DAY_WIDTH: Record<Zoom, number> = { week: 36, month: 12 };
export interface TimelineItem {
  id: string;
  stage_id: string;
  title: string;
  status: string;
  start: string;
  due: string;
  order: number;
}
export interface TimelineStage {
  id: string;
  name: string;
  colour: string;
  order: number;
}
export interface TimelineBar<T extends TimelineItem> {
  item: T;
  /** The bar's first and last day (start and due, either way round; one day when only one is set). */
  start: string;
  end: string;
  days: number;
  x: number;
  width: number;
  label: string;
  /** Whether the label fits inside the bar; if not, it goes just after it. */
  inside: boolean;
}
export interface TimelineGroup<T extends TimelineItem> {
  id: string;
  name: string;
  colour: string;
  rows: TimelineBar<T>[];
}
/** A month or week across the top: where it starts and how wide it is, clipped to the range. */
export interface TimelineHead {
  key: string;
  label: string;
  start: string;
  x: number;
  width: number;
}
export interface TimelineDay {
  date: string;
  day: number;
  x: number;
  weekend: boolean;
}
export interface TimelineLayout<T extends TimelineItem> {
  zoom: Zoom;
  dayWidth: number;
  start: string;
  end: string;
  days: number;
  width: number;
  months: TimelineHead[];
  weeks: TimelineHead[];
  daysList: TimelineDay[];
  /** The middle of today's column. */
  todayX: number;
  groups: TimelineGroup<T>[];
  unscheduled: T[];
}
/** An item's first and last day, or null when it has neither date. */
function spanOf(it: TimelineItem): [string, string] | null {
  const s = isDay(it.start) ? it.start : "";
  const d = isDay(it.due) ? it.due : "";
  if (s && d) return s <= d ? [s, d] : [d, s];
  if (s || d) return [s || d, s || d];
  return null;
}
/** Roughly how wide a label is at the view's 13 px text, with the bar's padding. */
const labelFits = (label: string, width: number) => width >= Math.max(64, label.length * 7 + 20);
export function timelineLayout<T extends TimelineItem>(items: readonly T[], stages: readonly TimelineStage[], today: string, zoom: Zoom): TimelineLayout<T> {
  const dayWidth = DAY_WIDTH[zoom];
  const stageOrder = new Map(stages.map((s) => [s.id, s.order]));
  const rank = (it: T) => stageOrder.get(it.stage_id) ?? Number.MAX_SAFE_INTEGER;
  const spans = new Map<string, [string, string]>();
  for (const it of items) {
    const s = spanOf(it);
    if (s) spans.set(it.id, s);
  }
  let lo = today;
  let hi = today;
  for (const [s, e] of spans.values()) {
    if (s < lo) lo = s;
    if (e > hi) hi = e;
  }
  const start = zoom === "week" ? mondayOf(lo) : firstOf(monthOf(lo));
  const end = zoom === "week" ? addDays(sundayOf(hi), 7) : lastOf(monthOf(hi));
  const days = daysBetween(start, end) + 1;
  const x = (d: string) => daysBetween(start, d) * dayWidth;
  const clip = (key: string, label: string, from: string, to: string): TimelineHead => {
    const a = from < start ? start : from;
    const b = to > end ? end : to;
    return { key, label, start: from, x: x(a), width: (daysBetween(a, b) + 1) * dayWidth };
  };
  const months: TimelineHead[] = [];
  for (let m = monthOf(start); m <= monthOf(end); m = shiftMonth(m, 1)) months.push(clip(m, monthLabel(m), firstOf(m), lastOf(m)));
  const weeks: TimelineHead[] = [];
  for (let w = mondayOf(start); w <= end; w = addDays(w, 7)) weeks.push(clip(w, shortDay(w), w, addDays(w, 6)));
  const daysList: TimelineDay[] = [];
  for (let i = 0, d = start; i < days; i++, d = addDays(d, 1)) daysList.push({ date: d, day: +d.slice(8, 10), x: i * dayWidth, weekend: weekdayOf(d) >= 5 });
  const groups: TimelineGroup<T>[] = [...stages]
    .sort((a, b) => a.order - b.order)
    .map((s) => ({
      id: s.id,
      name: s.name,
      colour: s.colour,
      rows: items
        .filter((it) => it.stage_id === s.id && spans.has(it.id))
        .map((it) => {
          const [a, b] = spans.get(it.id)!;
          const n = daysBetween(a, b) + 1;
          const width = n * dayWidth;
          return { item: it, start: a, end: b, days: n, x: x(a), width, label: it.title, inside: labelFits(it.title, width) };
        })
        .sort((p, q) => (p.start < q.start ? -1 : p.start > q.start ? 1 : p.item.order - q.item.order)),
    }))
    .filter((g) => g.rows.length > 0);
  const unscheduled = items.filter((it) => !spans.has(it.id)).sort((a, b) => rank(a) - rank(b) || a.order - b.order);
  return { zoom, dayWidth, start, end, days, width: days * dayWidth, months, weeks, daysList, todayX: (daysBetween(start, today) + 0.5) * dayWidth, groups, unscheduled };
}
// ---------- Calendar ----------
export interface CalendarDay {
  date: string;
  day: number;
  /** In the month shown, rather than the days before or after it that fill its first and last weeks. */
  inMonth: boolean;
  today: boolean;
  weekend: boolean;
}
export interface MonthGrid {
  month: string;
  label: string;
  /** The grid's first day (a Monday) and last day (a Sunday). */
  start: string;
  end: string;
  weeks: CalendarDay[][];
}
/** A month ("YYYY-MM") as weeks from Monday to Sunday, from the week of its 1st to the week of its last day. */
export function monthGrid(month: string, today = ""): MonthGrid {
  const start = mondayOf(firstOf(month));
  const end = sundayOf(lastOf(month));
  const weeks: CalendarDay[][] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (weekdayOf(d) === 0) weeks.push([]);
    weeks[weeks.length - 1]!.push({ date: d, day: +d.slice(8, 10), inMonth: monthOf(d) === month, today: d === today, weekend: weekdayOf(d) >= 5 });
  }
  return { month, label: monthLabel(month), start, end, weeks };
}
export interface DayItems<T> {
  all: T[];
  /** What fits in the day's box, in the order given. */
  shown: T[];
  /** How many more there are ("+2 more"). */
  more: number;
}
/** Each day on the grid that has items due, with the first `room` of them and how many more. Items off the grid, or without a due date, are left out. */
export function placeOnDays<T extends { due: string }>(grid: MonthGrid, items: readonly T[], room = 3): Map<string, DayItems<T>> {
  const out = new Map<string, DayItems<T>>();
  for (const it of items) {
    if (!isDay(it.due) || it.due < grid.start || it.due > grid.end) continue;
    const day = out.get(it.due) ?? { all: [], shown: [], more: 0 };
    day.all.push(it);
    if (day.shown.length < room) day.shown.push(it);
    else day.more += 1;
    out.set(it.due, day);
  }
  return out;
}
