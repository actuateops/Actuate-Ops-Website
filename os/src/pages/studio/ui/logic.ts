// The design kit's pure rules, kept apart from the components so the unit
// tests (test/studio/ui.test.ts) can check them: status counts and shares
// for the status bar, overdue dates, timeline maths, initials and avatar
// colours, and where the arrow keys move in a board. No React, no DOM.
import { AVATAR_COLOURS } from "../../../../shared/products/studio/colours.ts";
import type { StatusColour } from "../../../../shared/products/studio/vocab.ts";

/** One status a record can have, with its words and colour name. */
export interface StatusOption {
  value: string;
  label: string;
  colour: StatusColour;
}

export interface StatusCount extends StatusOption {
  count: number;
  /** Share of all counted rows, 0 to 1. */
  share: number;
  /** Whole percent; the percents of a list add up to 100 (largest remainder). */
  percent: number;
}

/**
 * How many rows have each status, in the options' order, skipping statuses
 * nobody has. Values that aren't an option are left out of the counts.
 */
export function statusCounts(values: readonly (string | null | undefined)[], options: readonly StatusOption[]): StatusCount[] {
  const tally = new Map<string, number>();
  for (const v of values) if (v != null && options.some((o) => o.value === v)) tally.set(v, (tally.get(v) ?? 0) + 1);
  const total = [...tally.values()].reduce((a, b) => a + b, 0);
  const used = options.filter((o) => (tally.get(o.value) ?? 0) > 0);
  if (!total) return [];
  const exact = used.map((o) => ((tally.get(o.value) ?? 0) * 100) / total);
  const percents = exact.map(Math.floor);
  let left = 100 - percents.reduce((a, b) => a + b, 0);
  // Hand the leftover points to the biggest remainders, earliest first on ties.
  const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (left <= 0) break;
    percents[i]! += 1;
    left -= 1;
  }
  return used.map((o, i) => {
    const count = tally.get(o.value) ?? 0;
    return { ...o, count, share: count / total, percent: percents[i]! };
  });
}

/** "3 Done, 2 Working on it and 1 Stuck": the status bar's words for screen readers and its hover card. */
export function countsInWords(counts: readonly StatusCount[]): string {
  if (!counts.length) return "No items";
  const parts = counts.map((c) => `${c.count} ${c.label}`);
  return parts.length < 2 ? parts[0]! : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** Days from a to b ("YYYY-MM-DD"): 1 when b is the day after a, negative when b is before a. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000);
}

const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);

/** A due date is overdue when it's before today and the work isn't done. Due today isn't overdue. */
export function isOverdue(due: string | null | undefined, today: string, done: boolean): boolean {
  return !done && isDay(due) && due < today;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "3 Jan"; with the year ("3 Jan 2026") when asked. */
export function shortDay(d: string, withYear = false): string {
  const day = `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`;
  return withYear ? `${day} ${d.slice(0, 4)}` : day;
}

/** A date cell's words: "3 Jan", with the year when it isn't this year's. */
export function dayLabel(d: string, today: string): string {
  return shortDay(d, d.slice(0, 4) !== today.slice(0, 4));
}

/** A timeline's length in days, counting both ends: 3 to 17 Jan is 15 days. */
export function timelineDays(start: string, end: string): number {
  return Math.max(1, daysBetween(start, end) + 1);
}

/**
 * How much of a timeline is behind us, from 0 to 1, counting today: none
 * before it starts, all of it once its last day comes or the work is done.
 */
export function timelineShare(start: string, end: string, today: string, done = false): number {
  if (done) return 1;
  if (today < start) return 0;
  if (today >= end) return 1;
  return Math.min(1, (daysBetween(start, today) + 1) / timelineDays(start, end));
}

/** "3 – 17 Jan" in one month, "28 Dec – 4 Jan" across two, "3 Jan" for a single day. */
export function timelineLabel(start: string, end: string): string {
  if (start === end) return shortDay(start);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${+start.slice(8, 10)} – ${shortDay(end)}`;
  return `${shortDay(start)} – ${shortDay(end)}`;
}

/** "Riya Sharma" → "RS"; titles (Dr, Mr, Ms…) skipped; one name gives one letter; nothing gives "?". */
export function initials(name: string): string {
  const words = name
    .trim()
    .replace(/^(dr|ca|mr|mrs|ms)\.?\s+/i, "")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w));
  const letters = words
    .slice(0, 1)
    .concat(words.length > 1 ? words.slice(-1) : [])
    .map((w) => [...w.replace(/^[^\p{L}\p{N}]+/u, "")][0]!.toUpperCase())
    .join("");
  return letters || "?";
}

/** The same name always gets the same colour (a small string hash over the palette). */
export function avatarColour(name: string): string {
  let h = 0;
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return AVATAR_COLOURS[h % AVATAR_COLOURS.length]!;
}

/** A position in a board: the row (counted across every open group) and the column. */
export interface Cell {
  row: number;
  col: number;
}

/**
 * Where a key moves the focus in a board of `rows` × `cols` cells, or null
 * when the key isn't a movement key. Arrows move one cell and stop at the
 * edges; Home and End go to the row's first and last cell (with Ctrl or ⌘,
 * the board's); PageUp and PageDown move `page` rows.
 */
export function nextCell(at: Cell, key: string, rows: number, cols: number, opts: { ctrl?: boolean; page?: number } = {}): Cell | null {
  if (rows < 1 || cols < 1) return null;
  const clamp = (c: Cell): Cell => ({ row: Math.min(rows - 1, Math.max(0, c.row)), col: Math.min(cols - 1, Math.max(0, c.col)) });
  const page = opts.page ?? 10;
  const here = clamp(at);
  switch (key) {
    case "ArrowUp":
      return clamp({ ...here, row: here.row - 1 });
    case "ArrowDown":
      return clamp({ ...here, row: here.row + 1 });
    case "ArrowLeft":
      return clamp({ ...here, col: here.col - 1 });
    case "ArrowRight":
      return clamp({ ...here, col: here.col + 1 });
    case "Home":
      return opts.ctrl ? { row: 0, col: 0 } : { ...here, col: 0 };
    case "End":
      return opts.ctrl ? { row: rows - 1, col: cols - 1 } : { ...here, col: cols - 1 };
    case "PageUp":
      return clamp({ ...here, row: here.row - page });
    case "PageDown":
      return clamp({ ...here, row: here.row + page });
    default:
      return null;
  }
}
