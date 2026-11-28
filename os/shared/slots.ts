// Free appointment slots: plain software, no AI. A slot needs the dentist to
// be working and free for the whole treatment, inside clinic hours, and (when
// the clinic tracks chairs) a free chair.

import { addMinutes, hhmm, minutesOf, weekdayKey, type Weekday } from "./dates.ts";

export type Hours = Partial<Record<Weekday, [string, string][]>>;

export const DEFAULT_HOURS: Hours = {
  mon: [["10:00", "14:00"], ["17:00", "21:00"]],
  tue: [["10:00", "14:00"], ["17:00", "21:00"]],
  wed: [["10:00", "14:00"], ["17:00", "21:00"]],
  thu: [["10:00", "14:00"], ["17:00", "21:00"]],
  fri: [["10:00", "14:00"], ["17:00", "21:00"]],
  sat: [["10:00", "14:00"], ["17:00", "20:00"]],
  sun: [],
};

export interface Booked {
  start: string;
  end: string;
  provider_id: string | null;
  chair_id: string | null;
}

export interface Slot {
  start: string;
  end: string;
  provider_id: string;
  chair_id: string | null;
}

export interface SlotQuery {
  day: string;
  duration: number;
  providers: { id: string; hours?: Hours | null }[];
  clinicHours: Hours;
  chairs: string[];
  booked: Booked[];
  step?: number;
  /** Earliest start, e.g. half an hour from now when booking for today. */
  from?: string;
  window?: "morning" | "afternoon" | "evening" | null;
  after?: string | null;
  before?: string | null;
  limit?: number;
}

const overlap = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1;

function intersect(a: [string, string][], b: [string, string][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [x0, x1] of a)
    for (const [y0, y1] of b) {
      const s = Math.max(minutesOf(x0), minutesOf(y0));
      const e = Math.min(minutesOf(x1), minutesOf(y1));
      if (s < e) out.push([s, e]);
    }
  return out;
}

export function findSlots(q: SlotQuery): Slot[] {
  const step = q.step ?? 15;
  const wd = weekdayKey(q.day);
  const clinic = q.clinicHours[wd] ?? [];
  const sameDay = q.booked.filter((b) => b.start.slice(0, 10) === q.day);
  const range = (b: Booked): [number, number] => [minutesOf(b.start.slice(11, 16)), minutesOf(b.end.slice(11, 16))];
  let lo = 0;
  let hi = 24 * 60;
  if (q.from) lo = Math.max(lo, minutesOf(q.from));
  if (q.after) lo = Math.max(lo, minutesOf(q.after));
  if (q.before) hi = Math.min(hi, minutesOf(q.before));
  if (q.window === "morning") hi = Math.min(hi, 12 * 60);
  if (q.window === "afternoon") {
    lo = Math.max(lo, 12 * 60);
    hi = Math.min(hi, 17 * 60);
  }
  if (q.window === "evening") lo = Math.max(lo, 17 * 60);

  const found: Slot[] = [];
  for (const p of q.providers) {
    // A dentist with their own hours works only on the days they list.
    const ranges = intersect(p.hours ? (p.hours[wd] ?? []) : clinic, clinic);
    const theirs = sameDay.filter((b) => b.provider_id === p.id).map(range);
    for (const [r0, r1] of ranges) {
      // Start on the step grid.
      for (let t = Math.ceil(Math.max(r0, lo) / step) * step; t + q.duration <= r1; t += step) {
        if (t + q.duration > hi && t >= hi) break;
        if (t < lo || t >= hi) continue;
        if (theirs.some(([b0, b1]) => overlap(t, t + q.duration, b0, b1))) continue;
        let chair: string | null = null;
        if (q.chairs.length) {
          chair =
            q.chairs.find(
              (c) =>
                !sameDay
                  .filter((b) => b.chair_id === c)
                  .map(range)
                  .some(([b0, b1]) => overlap(t, t + q.duration, b0, b1)),
            ) ?? null;
          if (!chair) continue;
        }
        const start = `${q.day}T${hhmm(t)}`;
        found.push({ start, end: addMinutes(start, q.duration), provider_id: p.id, chair_id: chair });
      }
    }
  }
  found.sort((a, b) => a.start.localeCompare(b.start) || q.providers.findIndex((p) => p.id === a.provider_id) - q.providers.findIndex((p) => p.id === b.provider_id));
  // One slot per start time: the first dentist in the list gets it.
  const seen = new Set<string>();
  const unique = found.filter((s) => (seen.has(s.start) ? false : (seen.add(s.start), true)));
  return q.limit ? unique.slice(0, q.limit) : unique;
}

/** Two slots to offer a patient: the earliest, and another at least 45 minutes later if there is one. */
export function pickOffer(slots: Slot[], n = 2): Slot[] {
  if (slots.length <= n) return slots;
  const out = [slots[0]!];
  for (const s of slots.slice(1)) {
    if (out.length >= n) break;
    const last = out[out.length - 1]!;
    if (minutesOf(s.start.slice(11, 16)) - minutesOf(last.start.slice(11, 16)) >= 45 || s.start.slice(0, 10) !== last.start.slice(0, 10)) out.push(s);
  }
  for (const s of slots) if (out.length < n && !out.includes(s)) out.push(s);
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** Is a proposed booking free? Returns the clash, if any. */
export function clashFor(b: Booked & { id?: string }, booked: (Booked & { id?: string })[]): (Booked & { id?: string }) | null {
  const s = b.start;
  const e = b.end;
  return (
    booked.find(
      (x) => (!b.id || x.id !== b.id) && x.start < e && s < x.end && ((b.provider_id && x.provider_id === b.provider_id) || (b.chair_id && x.chair_id === b.chair_id)),
    ) ?? null
  );
}
