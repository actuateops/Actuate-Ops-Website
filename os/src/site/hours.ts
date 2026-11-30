// Opening hours as the shell shows them (HoursView): helpers for products
// turning their own block's hours into it. The clinic core's shape (days
// with sessions) is clinicHours in src/site/clinic/.

import type { HoursView, OpenStatus } from "./registry.ts";

const WEEKDAY = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
/** "2026-11-30" → "mon". */
export const weekdayOf = (date: string) => WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()]!;

/**
 * The API's "open" line split for the sidebar: "Open now until 2 pm" →
 * "Open now" and "Until 2 pm"; "Closed now. Opens Monday at 10 am" →
 * "Closed now" and "Opens Monday at 10 am".
 */
export function splitOpen(open: boolean, label: string): OpenStatus {
  const m = /^(Open now|Closed now|Open|Closed)[.,]?\s*(.*)$/i.exec(label.trim());
  const more = m?.[2] ? m[2].replace(/^\w/, (c) => c.toUpperCase()) : undefined;
  return { open, now: m?.[1] ?? (open ? "Open now" : "Closed now"), more };
}

/** "10 am to 2 pm and 5 pm to 8:30 pm" → [{ from: "10:00", to: "14:00" }, { from: "17:00", to: "20:30" }]. */
export function rangesFromLabel(label: string): { from: string; to: string }[] {
  const t = (s: string) => {
    const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i.exec(s.trim());
    if (!m) return null;
    let h = Number(m[1]) % 12;
    if (m[3]!.toLowerCase() === "pm") h += 12;
    return `${String(h).padStart(2, "0")}:${m[2] ?? "00"}`;
  };
  const out: { from: string; to: string }[] = [];
  for (const part of label.split(/,| and /)) {
    const [a, b] = part.split(/\s+to\s+/);
    const from = a ? t(a) : null;
    const to = b ? t(b) : null;
    if (from && to) out.push({ from, to });
  }
  return out;
}

/** Hours as days with sessions (the clinic core's HoursDay, and others with the same shape), with the API's open line. */
export function sessionHours(days: { day: string; name: string; sessions: { from: string; to: string; label: string }[]; closed: boolean }[], open: { open_now: boolean; label: string }, text: string, today: string): HoursView {
  const t = days.find((d) => d.day === weekdayOf(today));
  return {
    status: [splitOpen(open.open_now, open.label)],
    today: t ? t.sessions.map((s) => ({ from: s.from, to: s.to })) : null,
    week: days.map((d) => ({ day: d.day, name: d.name, label: d.sessions.map((s) => s.label).join(", "), closed: d.closed })),
    text,
  };
}

/** Hours known only as a label a day ("7 am to 9:30 pm"), with the API's open line. */
export function labelHours(days: { day: string; name: string; label: string; closed: boolean }[], open: { open_now: boolean; label: string }, text: string, today: string): HoursView {
  const t = days.find((d) => d.day === weekdayOf(today));
  const ranges = t && !t.closed ? rangesFromLabel(t.label) : [];
  return {
    status: [splitOpen(open.open_now, open.label)],
    today: t ? (t.closed ? [] : ranges.length ? ranges : null) : null,
    week: days,
    text,
  };
}
