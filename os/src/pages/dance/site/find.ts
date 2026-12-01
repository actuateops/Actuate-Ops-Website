// The class finder's filter (Find a batch on home, and Find a class): the
// studio's batches from the site's "dance" block that fit an age, a style
// and days, those with live free places first. Plain TypeScript, so the
// tests can check it against the demo's own timetable.

import type { DanceBatchSummary, SiteDance } from "../../../../shared/products/dance/site.ts";

export interface FinderPick {
  /** "6".."17", or "adult". */
  age: string;
  /** A style id, or "any". */
  style: string;
  days: "any" | "weekdays" | "weekends";
}

const WEEKEND = new Set(["sat", "sun"]);

/** The batches that fit an age, a style and days, with live free places first. */
export function batchesFor(d: SiteDance, p: FinderPick): DanceBatchSummary[] {
  const age = p.age === "adult" ? null : Number(p.age);
  return d.batches
    .filter((b) => (age === null ? b.age_max === null || b.age_max >= 18 : (b.age_min ?? 0) <= age && (b.age_max === null || age <= b.age_max)))
    .filter((b) => p.style === "any" || b.style === p.style)
    .filter((b) => p.days === "any" || b.days.some((x) => (p.days === "weekends" ? WEEKEND.has(x) : !WEEKEND.has(x))))
    .sort((a, b) => Number(b.free > 0) - Number(a.free > 0));
}

/** "2 batches fit, both with free places", from the API's own free places. */
export function fitLine(items: DanceBatchSummary[]): string {
  const free = items.filter((b) => b.free > 0).length;
  if (!items.length) return "Nothing fits that yet";
  if (items.length === 1) return free ? `1 batch fits, ${items[0]!.free_label.toLowerCase()}` : "1 batch fits, full for now";
  const all = items.length === 2 ? "both" : "all";
  return `${items.length} batches fit, ${free === items.length ? `${all} with free places` : free ? `${free} with free places` : `${all} full for now`}`;
}
