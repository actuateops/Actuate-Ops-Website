// OB/GYN OS's rules, as plain software the Worker and the app share: a
// pregnancy's dates (the due date 280 days after the last period, unless
// the dating scan gives another), its week and trimester, the clinic's
// schedule turned into a timeline (done, booked, due, overdue, later), the
// blood pressure flag, Form F's completeness check, and the guard against
// recording a baby's sex. Nothing here diagnoses: the flags are for the
// doctor to review.

import { addDays, daysBetween, formatDate } from "../../dates.ts";

export const PREGNANCY_DAYS = 280;

// ---------- Dates ----------

export interface PregnancyDates {
  /** The last period the dates count from (from the dating scan's due date when there is one). */
  lmp: string;
  edd: string;
  /** Where the due date comes from. */
  by: "lmp" | "scan";
  /** Days since the last period, on the day asked about. */
  days: number;
  week: number;
  day: number;
  /** "20 weeks 3 days". */
  label: string;
  /** "20+3". */
  short: string;
  trimester: 1 | 2 | 3;
  /** 0 to 1 of the 40 weeks. */
  progress: number;
}

export const eddFromLmp = (lmp: string) => addDays(lmp, PREGNANCY_DAYS);
export const trimesterOf = (days: number): 1 | 2 | 3 => (days < 98 ? 1 : days < 196 ? 2 : 3);
export const TRIMESTERS = ["", "First", "Second", "Third"] as const;

/** "20 weeks 3 days", "20 weeks", "6 days". */
export function weeksText(days: number): string {
  const w = Math.floor(days / 7);
  const d = days % 7;
  const ws = w ? `${w} ${w === 1 ? "week" : "weeks"}` : "";
  const ds = d ? `${d} ${d === 1 ? "day" : "days"}` : "";
  return [ws, ds].filter(Boolean).join(" ") || "0 days";
}
export const weeksShort = (days: number) => `${Math.floor(days / 7)}+${days % 7}`;

/** A pregnancy's dates on a day (today, or the day of a scan or visit). Null without a last period or a due date. */
export function datesOf(p: { lmp?: string | null; edd_scan?: string | null; edd?: string | null }, on: string): PregnancyDates | null {
  const edd = p.edd_scan || (p.lmp ? eddFromLmp(p.lmp) : p.edd || "");
  if (!edd) return null;
  const lmp = addDays(edd, -PREGNANCY_DAYS);
  const days = Math.max(0, daysBetween(lmp, on));
  return {
    lmp,
    edd,
    by: p.edd_scan ? "scan" : "lmp",
    days,
    week: Math.floor(days / 7),
    day: days % 7,
    label: weeksText(days),
    short: weeksShort(days),
    trimester: trimesterOf(days),
    progress: Math.min(1, Math.round((days / PREGNANCY_DAYS) * 1000) / 1000),
  };
}

// ---------- The clinic's schedule ----------

export type StepKind = "visit" | "scan" | "test" | "vaccine";

export interface ScheduleStep {
  /** a-z, 0-9 and _: "nt_scan". */
  id: string;
  name: string;
  kind: StepKind;
  /** Weeks of pregnancy (or, after the birth, weeks after it). */
  from: number;
  to: number;
  /** A series of visits: one every so many weeks between from and to. */
  every: number | null;
  /** The service booked for it (a treatment id), or "" when none is set. */
  service_id: string;
  /** What records it: the scan type, the lab test or the vaccine ("nt", "gtt", "tdap"). */
  record: string;
  /** Counted from the birth (the postnatal check). */
  after_birth: boolean;
}

export const STEP_KIND_LABEL: Record<StepKind, string> = { visit: "Visit", scan: "Scan", test: "Test", vaccine: "Vaccine" };

const step = (id: string, name: string, kind: StepKind, from: number, to: number, o: { every?: number; record?: string; after_birth?: boolean } = {}): ScheduleStep => ({
  id,
  name,
  kind,
  from,
  to,
  every: o.every ?? null,
  service_id: "",
  record: o.record ?? "",
  after_birth: o.after_birth ?? false,
});

/** The schedule a clinic starts with (Settings changes it, and links each step to a service). */
export const DEFAULT_SCHEDULE: ScheduleStep[] = [
  step("first_visit", "First visit", "visit", 6, 10),
  step("dating_scan", "Dating scan", "scan", 6, 10, { record: "dating" }),
  step("nt_scan", "NT scan", "scan", 11, 14, { record: "nt" }),
  step("visits_4", "A visit every 4 weeks", "visit", 10, 28, { every: 4 }),
  step("anomaly_scan", "Anomaly scan", "scan", 18, 22, { record: "anomaly" }),
  step("gtt", "Glucose tolerance test", "test", 24, 28, { record: "gtt" }),
  step("tdap", "Tdap vaccine", "vaccine", 27, 36, { record: "tdap" }),
  step("visits_2", "A visit every 2 weeks", "visit", 28, 36, { every: 2 }),
  step("growth_scan", "Growth scan with Doppler", "scan", 32, 34, { record: "growth" }),
  step("visits_1", "A visit every week", "visit", 36, 41, { every: 1 }),
  step("postnatal", "Postnatal check", "visit", 6, 8, { after_birth: true }),
];

/** "6 to 10 weeks", "Until 28 weeks", "From 36 weeks", "6 weeks after the birth". */
export function weeksLabel(s: Pick<ScheduleStep, "from" | "to" | "every" | "after_birth">): string {
  if (s.after_birth) return `${s.from} weeks after the birth`;
  if (s.every && s.from <= 12) return `Until ${s.to} weeks`;
  if (s.every && s.to >= 40) return `From ${s.from} weeks`;
  return s.from === s.to ? `${s.from} weeks` : `${s.from} to ${s.to} weeks`;
}

// ---------- A pregnancy's timeline ----------

export type StepStatus = "done" | "booked" | "due" | "overdue" | "later" | "missed" | "skipped";

export const STEP_STATUS_LABEL: Record<StepStatus, string> = {
  done: "Done",
  booked: "Booked",
  due: "Due now",
  overdue: "Overdue",
  later: "Later",
  missed: "Not done",
  skipped: "Not needed",
};

/** What the clinic's records show for one pregnancy, as plain values. */
export interface Evidence {
  visits: { id: string; date: string }[];
  scans: { id: string; date: string; type: string }[];
  labs: { id: string; date: string; test: string; status: string }[];
  vaccines: { id: string; date: string; vaccine: string; status: string }[];
  /** Her appointments: done ones count as done, upcoming ones as booked. */
  appointments: { id: string; start: string; status: string; treatment_id: string; provider_id: string }[];
}

export interface TimelineStep {
  id: string;
  name: string;
  kind: StepKind;
  from_week: number;
  to_week: number;
  every: number | null;
  after_birth: boolean;
  weeks_label: string;
  window: { from: string; to: string };
  status: StepStatus;
  status_label: string;
  /** What showed it done, latest last. */
  done: { date: string; entity: string; id: string }[];
  /** The upcoming appointment for it. */
  booked: { appointment_id: string; start: string; provider_id: string } | null;
  /** A series of visits: when the next one is due. */
  next_due: string | null;
  /** A series of visits: done so far, and how many the schedule has. */
  count: { done: number; expected: number } | null;
  service_id: string;
  record: string;
}

export interface TimelinePregnancy {
  status: string;
  lmp?: string | null;
  edd_scan?: string | null;
  edd?: string | null;
  outcome_on?: string | null;
}

const UPCOMING = ["booked", "confirmed", "arrived", "in_chair"];

/** A series' grace before a missed visit counts as overdue. */
const graceOf = (every: number) => (every >= 4 ? 7 : every >= 2 ? 4 : 2);

/**
 * The clinic's schedule as one pregnancy's timeline on a day. `now` is
 * the local date and time (YYYY-MM-DDTHH:MM), so a booking later today
 * counts as booked.
 */
export function timelineOf(p: TimelinePregnancy, schedule: ScheduleStep[], ev: Evidence, now: string): TimelineStep[] {
  const today = now.slice(0, 10);
  const d = datesOf(p, today);
  if (!d) return [];
  const start = d.lmp;
  const ended = p.status === "ended" ? p.outcome_on || today : null;
  const born = p.status === "delivered" ? p.outcome_on || d.edd : null;
  const visits = [...ev.visits].sort((a, b) => a.date.localeCompare(b.date));
  const firstVisitStep = schedule.filter((s) => s.kind === "visit" && !s.every && !s.after_birth).sort((a, b) => a.from - b.from)[0]?.id;
  const doneAppts = ev.appointments.filter((a) => a.status === "done");
  const upcoming = ev.appointments.filter((a) => UPCOMING.includes(a.status) && a.start >= now).sort((a, b) => a.start.localeCompare(b.start));
  const out: TimelineStep[] = [];

  for (const s of schedule) {
    const base = s.after_birth ? (born ?? d.edd) : start;
    const win = { from: addDays(base, s.from * 7), to: addDays(base, s.to * 7) };
    const done: TimelineStep["done"] = [];
    const add = (date: string, entity: string, id: string) => done.push({ date, entity, id });
    let count: TimelineStep["count"] = null;
    let nextDue: string | null = null;
    let booked: TimelineStep["booked"] = null;
    const bookedIn = (from: string, to: string) => {
      const a = upcoming.find((x) => x.treatment_id === s.service_id && x.start.slice(0, 10) >= from && x.start.slice(0, 10) <= to);
      return a ? { appointment_id: a.id, start: a.start, provider_id: a.provider_id } : null;
    };

    if (s.kind === "visit" && s.every && !s.after_birth) {
      // A series of visits: each visit in its weeks counts once.
      const inSeries = visits.filter((v) => v.date >= win.from && v.date < win.to);
      for (const v of inSeries) add(v.date, "anc_visit", v.id);
      count = { done: inSeries.length, expected: Math.max(1, Math.floor((s.to - s.from) / s.every)) };
      const last = visits.filter((v) => v.date <= today).pop();
      nextDue = last ? addDays(last.date, s.every * 7) : win.from;
      if (nextDue < win.from) nextDue = win.from;
      if (nextDue >= win.to) nextDue = null;
      booked = nextDue || today < win.to ? bookedIn(win.from < today ? today : win.from, win.to) : null;
    } else if (s.kind === "visit") {
      // One visit: the first visit is done by any visit in the pregnancy; others by one near their weeks.
      if (s.after_birth) {
        if (born) for (const a of doneAppts) if (a.treatment_id === s.service_id && a.start.slice(0, 10) >= born) add(a.start.slice(0, 10), "appointment", a.id);
      } else {
        const near = visits.filter((v) => v.date >= addDays(win.from, -14) && v.date <= addDays(win.to, 28));
        const hit = s.id === firstVisitStep ? visits.slice(0, 1) : near.slice(0, 1);
        for (const v of hit) add(v.date, "anc_visit", v.id);
      }
      booked = bookedIn(addDays(win.from, -14), addDays(win.to, 14));
    } else {
      if (s.kind === "scan") for (const x of ev.scans) if (x.type === s.record) add(x.date, "scan", x.id);
      if (s.kind === "test") for (const x of ev.labs) if (x.test === s.record && x.status !== "ordered") add(x.date, "lab_test", x.id);
      if (s.kind === "vaccine") for (const x of ev.vaccines) if (x.vaccine === s.record && x.status === "given") add(x.date, "vaccine", x.id);
      booked = bookedIn(addDays(win.from, -21), addDays(win.to, 14));
    }
    // A done appointment for the step's own service counts too (when nothing else recorded it).
    if (!done.length && s.service_id && !(s.kind === "visit" && s.every)) {
      const lo = s.after_birth ? (born ?? "9999") : addDays(win.from, -21);
      const hi = s.after_birth ? addDays(win.to, 28) : addDays(win.to, 28);
      for (const a of doneAppts) if (a.treatment_id === s.service_id && a.start.slice(0, 10) >= lo && a.start.slice(0, 10) <= hi) add(a.start.slice(0, 10), "appointment", a.id);
    }
    done.sort((a, b) => a.date.localeCompare(b.date));

    let status: StepStatus;
    if (ended) {
      status = done.length ? "done" : win.to < ended ? "missed" : "skipped";
    } else if (born && !s.after_birth) {
      status = done.length ? "done" : win.from < born ? "missed" : "skipped";
    } else if (s.after_birth && !born) {
      status = "later";
    } else if (count) {
      if (today >= win.to || nextDue === null) status = count.done ? "done" : today >= win.to ? "missed" : "later";
      else if (booked) status = "booked";
      else if (today > addDays(nextDue, graceOf(s.every!))) status = "overdue";
      else if (today >= addDays(nextDue, -7)) status = "due";
      else status = "later";
    } else if (done.length) {
      status = "done";
    } else if (booked) {
      status = "booked";
    } else if (today < win.from) {
      status = "later";
    } else if (today <= win.to) {
      status = "due";
    } else {
      // Four weeks past its window, a step can't usefully be done any more.
      status = today <= addDays(win.to, 28) ? "overdue" : "missed";
    }
    out.push({
      id: s.id,
      name: s.name,
      kind: s.kind,
      from_week: s.from,
      to_week: s.to,
      every: s.every,
      after_birth: s.after_birth,
      weeks_label: weeksLabel(s),
      window: win,
      status,
      status_label: STEP_STATUS_LABEL[status],
      done,
      booked: status === "done" && !count ? null : booked,
      next_due: count && status !== "done" && status !== "missed" ? nextDue : null,
      count,
      service_id: s.service_id,
      record: s.record,
    });
  }
  return out.sort((a, b) => a.window.from.localeCompare(b.window.from) || a.window.to.localeCompare(b.window.to));
}

/** What comes next: due or overdue first (soonest closing), then booked, then the next later step. */
export function nextStep(steps: TimelineStep[]): TimelineStep | null {
  const pick = (st: StepStatus[]) => steps.filter((s) => st.includes(s.status));
  const urgent = pick(["overdue", "due"]).sort((a, b) => (a.next_due ?? a.window.to).localeCompare(b.next_due ?? b.window.to));
  if (urgent[0]) return urgent[0];
  const booked = pick(["booked"]).sort((a, b) => (a.booked?.start ?? "").localeCompare(b.booked?.start ?? ""));
  if (booked[0]) return booked[0];
  return pick(["later"]).sort((a, b) => (a.next_due ?? a.window.from).localeCompare(b.next_due ?? b.window.from))[0] ?? null;
}

/** "Now, until Wed 9 Dec", "Wed 23 Dec to Wed 20 Jan", "From Wed 20 Jan", "Next due Sat 12 Dec". */
export function windowLabel(s: Pick<TimelineStep, "window" | "status" | "every" | "next_due" | "after_birth" | "from_week">, today: string): string {
  const f = (d: string) => formatDate(d, { weekday: true, noYear: d.slice(0, 4) === today.slice(0, 4) });
  if (s.after_birth && s.status === "later") return `About ${s.from_week} weeks after the birth`;
  if (s.every) {
    if (s.next_due && s.status === "overdue") return `Due since ${f(s.next_due)}`;
    if (s.next_due && s.status === "due") return s.next_due <= today ? "Due now" : `Due ${f(s.next_due)}`;
    if (s.window.from > today) return `From ${f(s.window.from)}`;
    if (s.next_due) return `Next due ${f(s.next_due)}`;
    return `Until ${f(s.window.to)}`;
  }
  if (s.window.from <= today && today <= s.window.to) return `Now, until ${f(s.window.to)}`;
  if (s.window.to < today) return `Was due by ${f(s.window.to)}`;
  return `${f(s.window.from)} to ${f(s.window.to)}`;
}

// ---------- Blood pressure ----------

export interface BpLimit {
  sys: number;
  dia: number;
}
export const DEFAULT_BP: BpLimit = { sys: 140, dia: 90 };

/** At or over the clinic's limit, on either number: a flag for the doctor, not a diagnosis. */
export const bpHigh = (sys: number | null | undefined, dia: number | null | undefined, limit: BpLimit = DEFAULT_BP) => (typeof sys === "number" && sys >= limit.sys) || (typeof dia === "number" && dia >= limit.dia);

// ---------- Form F ----------

export interface FormFLike {
  patient_name?: string | null;
  age?: number | null;
  relative?: string | null;
  address?: string | null;
  self_referred?: boolean | null;
  referred_by?: string | null;
  lmp?: string | null;
  weeks?: number | null;
  indication?: string | null;
  indication_note?: string | null;
  procedure?: string | null;
  procedure_date?: string | null;
  result?: string | null;
  doctor_id?: string | null;
  woman_declared?: boolean | null;
  woman_declared_on?: string | null;
  doctor_declared?: boolean | null;
  doctor_declared_on?: string | null;
}

/** What a Form F still needs before the register counts it complete, as { field, label } in plain words. */
export function formFMissing(f: FormFLike): { field: string; label: string }[] {
  const out: { field: string; label: string }[] = [];
  const need = (ok: unknown, field: string, label: string) => {
    if (!ok) out.push({ field, label });
  };
  const text = (v: string | null | undefined) => !!(v && v.trim());
  need(text(f.patient_name), "patient_name", "her name");
  need(typeof f.age === "number" && f.age > 0, "age", "her age");
  need(text(f.relative), "relative", "her husband's or father's name");
  need(text(f.address), "address", "her address");
  need(f.self_referred === true || text(f.referred_by), "referred_by", "who referred her, or that she came on her own");
  need(text(f.lmp) || (typeof f.weeks === "number" && f.weeks > 0), "weeks", "the weeks of pregnancy or her last period");
  need(text(f.indication) && (f.indication !== "other" || text(f.indication_note)), "indication", "the indication");
  need(text(f.procedure), "procedure", "the procedure");
  need(text(f.procedure_date), "procedure_date", "the date of the procedure");
  need(text(f.result), "result", "the result");
  need(text(f.doctor_id), "doctor_id", "the doctor who did it");
  need(f.woman_declared === true && text(f.woman_declared_on), "woman_declared", "her signed declaration, with the date");
  need(f.doctor_declared === true && text(f.doctor_declared_on), "doctor_declared", "the doctor's signed declaration, with the date");
  return out;
}

/** The two declarations Form F needs, as printed on it. */
export const DECLARATIONS = {
  woman: (name: string) => `I, ${name || "the woman named above"}, declare that by undergoing this prenatal diagnostic procedure I do not want to know the sex of my foetus.`,
  doctor: (doctor: string, name: string) => `I, ${doctor || "the doctor named above"}, declare that while carrying out this ultrasound on ${name || "the woman named above"}, I have neither detected nor disclosed the sex of her foetus to anybody in any manner.`,
};

/** The day the month's Form F report is due with the Appropriate Authority: the 5th of the next month. */
export const reportDue = (month: string) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, "0")}-05`;
};

// ---------- The baby's sex: never recorded before birth ----------

const SEX_WORDS = [
  /\b(male|female)\s+(foetus|fetus|baby|child|sex)\b/,
  /\b(foetal|fetal|baby'?s?|foetus|fetus)\s+(sex|gender)\b/,
  /\b(sex|gender)\s+(of\s+)?(the\s+|her\s+)?(foetus|fetus|baby|child)\b/,
  /\b(it'?s|it is|its)\s+a\s+(boy|girl)\b/,
  /\bbaby\s+(boy|girl)\b/,
  /\b(boy|girl)\s+(baby|child)\b/,
  /\bgender\s*[:=-]/,
  /\bsex\s*[:=-]\s*(m|f|male|female)\b/,
  /लड़का है|लड़की है|बेटा है|बेटी है|लिंग/,
];

/** Does text (a scan's findings, a visit note) state or hint at the sex of a baby before birth? Such text is refused. */
export function mentionsFoetalSex(text: string | null | undefined): boolean {
  if (!text) return false;
  const t = ` ${text.toLowerCase().replace(/\s+/g, " ")} `;
  return SEX_WORDS.some((re) => re.test(t));
}

export const SEX_REFUSED = "This can't be saved: it mentions the baby's sex. The PCPNDT Act forbids finding out, recording or telling anyone the sex of a baby before birth. Take it out and save again.";
