// OB/GYN OS on the server: its settings ("obgyn": the schedule, the blood
// pressure limit, the screening interval, week-by-week notes, beds, the
// PCPNDT registration, each doctor's focus and the discharge summary
// template), and what its API, pipeline, jobs and website share: who gives
// which service, a pregnancy's records and timeline, the blood pressure
// flag and Form F numbering. The rules themselves are plain functions in
// shared/products/obgyn/pregnancy.ts.

import type { Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { addDays, daysBetween, formatDate, formatTime, relativeDay } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { RISKS, SCAN_TYPES, LAB_TESTS, VACCINES } from "../../../shared/products/obgyn/entities.ts";
import { OBGYN_SPECIALTIES } from "../../../shared/products/obgyn/index.ts";
import {
  bpHigh,
  datesOf,
  DEFAULT_BP,
  DEFAULT_SCHEDULE,
  mentionsFoetalSex,
  nextStep,
  timelineOf,
  TRIMESTERS,
  windowLabel,
  type BpLimit,
  type Evidence,
  type PregnancyDates,
  type ScheduleStep,
  type StepKind,
  type TimelineStep,
} from "../../../shared/products/obgyn/pregnancy.ts";
import { getRec, getSetting, listAll, type ListQuery } from "../../db.ts";
import { nowOf, todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad } from "../../http.ts";
import { queueItem } from "../../messaging.ts";
import { resources, type Appt, type ClinicResources, type Patient, type Provider, type Treatment } from "../../clinic.ts";
import type { SettingDef } from "../../products.ts";

// ---------- Records as OB/GYN OS reads them ----------

export interface Preg {
  anc_no: string;
  patient_id: string;
  patient_name: string;
  lmp: string;
  edd_lmp: string;
  edd_scan: string;
  edd: string;
  gravida: number | null;
  para: number | null;
  living: number | null;
  abortions: number | null;
  blood_group: string;
  rh: string;
  risks: string[];
  risk_note: string;
  doctor_id: string;
  birth_plan: string;
  weekly: boolean;
  status: string;
  outcome_on: string;
  delivery: string;
  babies: number | null;
  baby_weight: number | null;
  outcome_note: string;
  package_invoice_id: string;
  reminded: Record<string, string> | null;
}

export interface Visit {
  pregnancy_id: string;
  patient_id: string;
  patient_name: string;
  date: string;
  week: string;
  provider_id: string;
  appointment_id: string;
  weight: number | null;
  bp_sys: number | null;
  bp_dia: number | null;
  fundal_height: number | null;
  fhr: number | null;
  presentation: string;
  swelling: string;
  urine_protein: string;
  urine_sugar: string;
  notes: string;
  next_visit: string;
  bp_flag: boolean;
}

export interface Scan {
  patient_id: string;
  patient_name: string;
  pregnancy_id: string;
  type: string;
  date: string;
  week: string;
  provider_id: string;
  referred_by: string;
  indication: string;
  findings: string;
  report_file: string;
  appointment_id: string;
  status: string;
}

export interface FormF {
  ref_no: string;
  serial: number | null;
  month: string;
  scan_id: string;
  patient_id: string;
  patient_name: string;
  age: number | null;
  relative: string;
  address: string;
  phone: string;
  self_referred: boolean;
  referred_by: string;
  lmp: string;
  weeks: number | null;
  living_children: number | null;
  indication: string;
  indication_note: string;
  procedure: string;
  procedure_date: string;
  result: string;
  doctor_id: string;
  woman_declared: boolean;
  woman_declared_on: string;
  woman_signed_name: string;
  doctor_declared: boolean;
  doctor_declared_on: string;
  missing: { field: string; label: string }[] | null;
  status: string;
}

export interface Lab {
  patient_id: string;
  patient_name: string;
  pregnancy_id: string;
  test: string;
  date: string;
  sample_on: string;
  result_on: string;
  result: string;
  value: number | null;
  unit: string;
  abnormal: boolean;
  reviewed_by: string;
  reviewed_on: string;
  lab: string;
  report_file: string;
  recall_on: string;
  status: string;
}

export interface Vax {
  patient_id: string;
  patient_name: string;
  pregnancy_id: string;
  vaccine: string;
  dose: number | null;
  due_on: string;
  given_on: string;
  batch: string;
  given_by: string;
  notes: string;
  reminded_on: string;
  status: string;
}

export interface Admission {
  ip_no: string;
  patient_id: string;
  patient_name: string;
  pregnancy_id: string;
  bed: string;
  reason: string;
  admitted_at: string;
  discharged_at: string;
  doctor_id: string;
  package_id: string;
  deposit: number | null;
  notes: string;
  summary: string;
  invoice_id: string;
  status: string;
}

export interface PatientFull extends Patient {
  dob: string;
  gender: string;
  address: string;
  email: string;
  conditions: string[];
  allergies: string[];
  medicines: string[];
  referred_by: string;
  notes: string;
  status: string;
}

// ---------- Settings ----------

export interface Bed {
  id: string;
  name: string;
  kind: "labour" | "ward" | "private";
  active: boolean;
}

export interface WeekNote {
  week: number;
  text: string;
}

export interface ObgynSettings {
  /** The clinic's schedule: each pregnancy's timeline. */
  schedule: ScheduleStep[];
  /** Blood pressure at or over this (either number) is flagged for the doctor. */
  bp: BpLimit;
  /** Pap smear or HPV test recalls, months after the last one. */
  screening_months: number;
  /** Week-by-week notes, for patients who ask for them. Each message only says a note is on her page. */
  weekly: { on: boolean; notes: WeekNote[] };
  /** The maternity home's beds (none: no maternity home). */
  beds: Bed[];
  /** The clinic's registration under the PCPNDT Act, for Form F and the monthly report. */
  pcpndt: { reg_no: string; valid_until: string; authority: string; machines: string };
  /** What each doctor sees patients for, as the website and the assistant say it. */
  doctors: { provider_id: string; focus: string }[];
  /** The discharge summary's template: {name}, {age}, {ip_no}, {admitted}, {discharged}, {days}, {reason}, {doctor}, {outcome}, {medicines}, {follow_up}, {clinic}, {address}, {phone}. */
  discharge: string;
}

export const DEFAULT_DISCHARGE = `Discharge summary
{clinic}, {address}

Name: {name}
Age: {age}
IP no.: {ip_no}
Admitted: {admitted}
Discharged: {discharged} ({days})
Reason for admission: {reason}
Doctor: {doctor}

{outcome}

Condition at discharge:

Medicines:
{medicines}

Advice:

Follow-up: {follow_up}

Call us or come in straight away for heavy bleeding, a fever, severe pain, a bad headache or blurred vision, or a wound that is red, swollen or leaking. The labour room is open 24 hours: {phone}.`;

export const DEFAULT_OBGYN: ObgynSettings = {
  schedule: DEFAULT_SCHEDULE,
  bp: DEFAULT_BP,
  screening_months: 36,
  weekly: { on: false, notes: [] },
  beds: [],
  pcpndt: { reg_no: "", valid_until: "", authority: "", machines: "" },
  doctors: [],
  discharge: DEFAULT_DISCHARGE,
};

export const obgynSettings = (env: Env) => getSetting<ObgynSettings>(env.DB, "obgyn", DEFAULT_OBGYN);

const ID = /^[a-z0-9_]{2,30}$/;
const str = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim() : "");
const text = (v: unknown, max: number, label: string, required = false) => {
  const s = str(v);
  if (required && !s) throw bad(`${label} is needed.`);
  if (s.length > max) throw bad(`${label} is too long (${max} characters at most).`);
  return s;
};
const int = (v: unknown, lo: number, hi: number, label: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw bad(`${label} must be a whole number from ${lo} to ${hi}.`);
  return n;
};
const list = (v: unknown, max: number, label: string): unknown[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw bad(`${label} must be a list.`);
  if (v.length > max) throw bad(`${label}: ${max} at most.`);
  return v;
};
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** The "obgyn" setting as the owner saves it: what's sent is checked, the rest kept. */
async function validateSettings(env: Env, v: Record<string, unknown>): Promise<ObgynSettings> {
  const cur = await obgynSettings(env);
  const out: ObgynSettings = { ...DEFAULT_OBGYN, ...cur };
  const res = await resources(env);
  const allTreatments = await listAll<Treatment>(env.DB, "treatment");
  if ("schedule" in v) {
    const seen = new Set<string>();
    out.schedule = list(v.schedule, 30, "The schedule").map((x, i) => {
      const o = obj(x);
      const id = str(o.id) || `step_${i + 1}`;
      if (!ID.test(id) || seen.has(id)) throw bad(`Step ${i + 1} of the schedule needs its own short id (a-z, 0-9 and _).`, "schedule");
      seen.add(id);
      const name = text(o.name, 80, `Step ${i + 1}'s name`, true);
      const kind = str(o.kind) as StepKind;
      if (!["visit", "scan", "test", "vaccine"].includes(kind)) throw bad(`${name}: choose visit, scan, test or vaccine.`, "schedule");
      const after = o.after_birth === true;
      const from = int(o.from, 0, after ? 52 : 45, `${name}: the first week`);
      const to = int(o.to, 0, after ? 52 : 45, `${name}: the last week`);
      if (to < from) throw bad(`${name}: the last week can't be before the first.`, "schedule");
      const every = o.every === null || o.every === undefined || o.every === "" ? null : int(o.every, 1, 8, `${name}: weeks between visits`);
      if (every && kind !== "visit") throw bad(`${name}: only visits repeat.`, "schedule");
      const service_id = str(o.service_id);
      if (service_id && !allTreatments.some((t) => t.id === service_id)) throw bad(`${name}: that service isn't on the price list.`, "schedule");
      const record = str(o.record);
      if (record && !/^[a-z0-9_]{1,30}$/.test(record)) throw bad(`${name}: what records it must be a short key like nt or gtt.`, "schedule");
      return { id, name, kind, from, to, every, service_id, record, after_birth: after };
    });
  }
  if ("bp" in v) {
    const b = obj(v.bp);
    out.bp = { sys: int(b.sys ?? cur.bp.sys, 100, 200, "The upper blood pressure limit"), dia: int(b.dia ?? cur.bp.dia, 60, 130, "The lower blood pressure limit") };
  }
  if ("screening_months" in v) out.screening_months = int(v.screening_months, 6, 120, "The screening interval (months)");
  if ("weekly" in v) {
    const w = obj(v.weekly);
    const weeks = new Set<number>();
    out.weekly = {
      on: "on" in w ? w.on === true : cur.weekly.on,
      notes:
        "notes" in w
          ? list(w.notes, 45, "Week-by-week notes").map((x) => {
              const o = obj(x);
              const week = int(o.week, 1, 42, "A note's week");
              if (weeks.has(week)) throw bad(`There are two notes for week ${week}.`, "weekly");
              weeks.add(week);
              const t = text(o.text, 600, `The note for week ${week}`, true);
              if (mentionsFoetalSex(t)) throw bad(`The note for week ${week} mentions the baby's sex, which the PCPNDT Act forbids.`, "weekly");
              return { week, text: t };
            })
          : cur.weekly.notes,
    };
  }
  if ("beds" in v) {
    const seen = new Set<string>();
    const beds = list(v.beds, 60, "Beds").map((x, i) => {
      const o = obj(x);
      const name = text(o.name, 40, `Bed ${i + 1}'s name`, true);
      const id = str(o.id) || name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30);
      if (!ID.test(id) || seen.has(id)) throw bad(`${name}: each bed needs its own id.`, "beds");
      seen.add(id);
      const kind = str(o.kind) as Bed["kind"];
      if (!["labour", "ward", "private"].includes(kind)) throw bad(`${name}: choose labour room, ward or private room.`, "beds");
      return { id, name, kind, active: o.active !== false };
    });
    // A bed someone is in can't go.
    const inUse = await listAll<Admission>(env.DB, "admission", { status: ["admitted"] });
    for (const a of inUse) if (!beds.some((b) => b.id === a.data.bed && b.active)) throw bad(`${a.data.patient_name} is in ${bedName(cur.beds, a.data.bed)}. Move or discharge her first.`, "beds");
    out.beds = beds;
  }
  if ("pcpndt" in v) {
    const p = obj(v.pcpndt);
    const until = str(p.valid_until ?? cur.pcpndt.valid_until);
    if (until && !/^\d{4}-\d{2}-\d{2}$/.test(until)) throw bad("The registration's end date must be a date.", "pcpndt");
    out.pcpndt = {
      reg_no: text(p.reg_no ?? cur.pcpndt.reg_no, 60, "The PCPNDT registration number"),
      valid_until: until,
      authority: text(p.authority ?? cur.pcpndt.authority, 200, "The Appropriate Authority"),
      machines: text(p.machines ?? cur.pcpndt.machines, 300, "The registered ultrasound machines"),
    };
  }
  if ("doctors" in v) {
    out.doctors = list(v.doctors, 30, "Doctors").map((x) => {
      const o = obj(x);
      const id = str(o.provider_id);
      if (!res.providers.some((p) => p.id === id)) throw bad("One of the doctors isn't on the list of doctors.", "doctors");
      return { provider_id: id, focus: text(o.focus, 120, "What a doctor sees patients for") };
    });
  }
  if ("discharge" in v) out.discharge = text(v.discharge, 4000, "The discharge summary template", true);
  return out;
}

export const obgynSetting: SettingDef = { key: "obgyn", read: obgynSettings, validate: validateSettings };

export const bedName = (beds: Bed[], id: string) => beds.find((b) => b.id === id)?.name ?? id;

// ---------- Labels ----------

export const riskLabels = (risks: string[] | null | undefined) => (risks ?? []).map((r) => optionLabel(RISKS, r));
export const scanLabel = (t: string) => optionLabel(SCAN_TYPES, t) || "Scan";
export const labLabel = (t: string) => optionLabel(LAB_TESTS, t) || "Test";
export const vaccineLabel = (t: string) => optionLabel(VACCINES, t) || "Vaccine";
export const specialtyLabel = (v: string | undefined) => optionLabel(OBGYN_SPECIALTIES, v ?? "") || "Doctor";
export const isHighRisk = (p: { risks?: string[] | null }) => (p.risks ?? []).length > 0;
export const ageOn = (dob: string | null | undefined, on: string): number | null => {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  let age = Number(on.slice(0, 4)) - Number(dob.slice(0, 4));
  if (on.slice(5) < dob.slice(5)) age -= 1;
  return age >= 0 && age < 130 ? age : null;
};
/** "Sat 12 Dec", with the year only when it isn't this year's. */
export const dayLabel = (date: string, today: string) => formatDate(date, { weekday: true, noYear: date.slice(0, 4) === today.slice(0, 4) });
/** "Wednesday 14 April 2027". */
export const longDate = (date: string) => formatDate(date, { weekday: true, long: true });

// ---------- Who gives what ----------

const RADIOLOGY = ["radiologist", "sonologist", "fetal_medicine_specialist"];
const NURSING = ["nurse"];
const OBSTETRIC = ["obstetrician_and_gynaecologist", "obstetrician"];
const GYNAE = ["obstetrician_and_gynaecologist", "gynaecologist", "fertility_specialist", "gynaecological_oncologist"];

export const isDoctor = (p: Rec<Provider>) => !NURSING.includes(p.data.specialty ?? "") && !["lactation_consultant", "dietitian", "physiotherapist"].includes(p.data.specialty ?? "");
export const isRadiologist = (p: Rec<Provider>) => RADIOLOGY.includes(p.data.specialty ?? "");

/** Who can be booked for a service: the ones it names, else by its kind (scans with the radiologist, tests and vaccines with the nurse, visits with the doctors). */
export function providersFor(t: Rec<Treatment> | null, res: ClinicResources): Rec<Provider>[] {
  const active = res.providers;
  if (t?.data.providers?.length) {
    const named = active.filter((p) => t.data.providers!.includes(p.id));
    if (named.length) return named;
  }
  const cat = t?.data.category ?? "consultation";
  const doctors = active.filter((p) => isDoctor(p) && !isRadiologist(p));
  if (cat === "scan" || cat === "fertility" && /follic/i.test(t?.data.name ?? "")) {
    const r = active.filter(isRadiologist);
    return r.length ? r : doctors;
  }
  if (cat === "lab_tests" || cat === "vaccination") {
    const n = active.filter((p) => NURSING.includes(p.data.specialty ?? ""));
    return n.length ? n : doctors;
  }
  if (["antenatal_care", "postnatal_care", "delivery"].includes(cat)) {
    const o = doctors.filter((p) => OBSTETRIC.includes(p.data.specialty ?? ""));
    return o.length ? [...o, ...doctors.filter((p) => !o.includes(p))] : doctors;
  }
  return doctors.length ? doctors : active;
}

/** What each doctor sees patients for, from Settings (else from their specialty). */
export function focusOf(s: ObgynSettings, p: Rec<Provider>): string {
  const own = s.doctors.find((d) => d.provider_id === p.id)?.focus;
  if (own) return own;
  const sp = p.data.specialty ?? "";
  if (OBSTETRIC.includes(sp)) return "Pregnancy care and deliveries";
  if (RADIOLOGY.includes(sp)) return "Ultrasound and pregnancy scans";
  if (sp === "gynaecologist") return "Gynaecology";
  if (sp === "fertility_specialist") return "Fertility";
  if (sp === "nurse") return "Tests and vaccines";
  return specialtyLabel(sp);
}

/** The doctor for a topic: one whose focus names it, else by specialty. */
export function doctorFor(topic: "pregnancy" | "pcos" | "fertility" | "menopause" | "contraception" | "screening" | "laparoscopy" | "scan" | "general", res: ClinicResources, s: ObgynSettings): Rec<Provider> | null {
  const docs = res.providers.filter((p) => isDoctor(p));
  const words: Record<string, RegExp> = {
    pregnancy: /pregnan|deliver|antenatal|high-risk|obstetric/i,
    pcos: /pcos|period|hormone/i,
    fertility: /fertil|ivf|iui|conceiv/i,
    menopause: /menopaus/i,
    contraception: /contracep|family planning/i,
    screening: /screen|pap|cervical/i,
    laparoscopy: /laparoscop|surgery|keyhole/i,
    scan: /ultrasound|scan|sonograph/i,
    general: /gynaecolog/i,
  };
  const re = words[topic]!;
  const byFocus = docs.find((p) => re.test(focusOf(s, p)) && (topic === "scan" ? isRadiologist(p) : !isRadiologist(p)));
  if (byFocus) return byFocus;
  const sp = (list: string[]) => docs.find((p) => list.includes(p.data.specialty ?? ""));
  if (topic === "scan") return docs.find(isRadiologist) ?? null;
  if (topic === "pregnancy") return sp(OBSTETRIC) ?? sp(GYNAE) ?? docs.find((p) => !isRadiologist(p)) ?? null;
  return sp(["gynaecologist", "fertility_specialist"]) ?? sp(GYNAE) ?? docs.find((p) => !isRadiologist(p)) ?? null;
}

/** The service a scan type, test or vaccine is booked as, from the schedule (else by name). */
export function serviceFor(res: ClinicResources, s: ObgynSettings, kind: string, record: string): Rec<Treatment> | null {
  const step = s.schedule.find((x) => x.record === record && x.kind === kind && x.service_id);
  const byStep = step ? res.treatments.find((t) => t.id === step.service_id) : undefined;
  if (byStep) return byStep;
  const NAMES: Record<string, RegExp> = {
    dating: /dating|early pregnancy/i,
    nt: /\bNT\b/,
    anomaly: /anomaly/i,
    growth: /growth/i,
    pelvic: /pelvic/i,
    follicle: /follicle/i,
    gtt: /glucose/i,
    anc_profile: /pregnancy blood|blood tests/i,
    pap: /pap/i,
    hpv: /HPV test/i,
    tdap: /tdap/i,
  };
  const re = NAMES[record];
  return re ? (res.treatments.find((t) => re.test(t.data.name)) ?? null) : null;
}

/** The services for kinds of visit. */
export function visitService(res: ClinicResources, s: ObgynSettings, what: "antenatal" | "consultation" | "postnatal"): Rec<Treatment> | null {
  if (what === "antenatal") {
    const step = s.schedule.find((x) => x.kind === "visit" && x.every && x.service_id);
    return (step && res.treatments.find((t) => t.id === step.service_id)) || res.treatments.find((t) => t.data.category === "antenatal_care" && !/package/i.test(t.data.name)) || null;
  }
  if (what === "postnatal") {
    const step = s.schedule.find((x) => x.after_birth && x.service_id);
    return (step && res.treatments.find((t) => t.id === step.service_id)) || res.treatments.find((t) => t.data.category === "postnatal_care") || null;
  }
  return res.treatments.find((t) => t.data.category === "consultation" && /consult/i.test(t.data.name)) ?? res.treatments.find((t) => t.data.category === "consultation") ?? null;
}

// ---------- Loading records in bulk ----------

/** Records whose parent is one of many (in chunks, to stay inside D1's limit on bound values). */
export async function byParents<T>(env: Env, entity: string, parents: string[], q: Omit<ListQuery, "parents"> = {}): Promise<Rec<T>[]> {
  const out: Rec<T>[] = [];
  const ids = [...new Set(parents)].filter(Boolean);
  for (let i = 0; i < ids.length; i += 80) out.push(...(await listAll<T>(env.DB, entity, { ...q, parents: ids.slice(i, i + 80) })));
  return out;
}

/** Records by id, in chunks. */
export async function byIds<T>(env: Env, entity: string, ids: string[]): Promise<Rec<T>[]> {
  const out: Rec<T>[] = [];
  const list = [...new Set(ids)].filter(Boolean);
  for (let i = 0; i < list.length; i += 80) out.push(...(await listAll<T>(env.DB, entity, { ids: list.slice(i, i + 80) })));
  return out;
}

/** Everything the timelines of these pregnancies read, in five queries. */
export interface World {
  visits: Rec<Visit>[];
  scans: Rec<Scan>[];
  labs: Rec<Lab>[];
  vaccines: Rec<Vax>[];
  appointments: Rec<Appt>[];
}

export async function worldOf(env: Env, pregs: Rec<Preg>[]): Promise<World> {
  const patients = pregs.map((p) => p.data.patient_id);
  const [visits, scans, labs, vaccines, appointments] = await Promise.all([
    byParents<Visit>(env, "anc_visit", pregs.map((p) => p.id)),
    byParents<Scan>(env, "scan", patients),
    byParents<Lab>(env, "lab_test", patients),
    byParents<Vax>(env, "vaccine", patients),
    byParents<Appt>(env, "appointment", patients),
  ]);
  return { visits, scans, labs, vaccines, appointments };
}

/** One pregnancy's share of the records, as the timeline reads them. */
export function evidenceOf(p: Rec<Preg>, w: World, today: string): Evidence {
  const d = datesOf(p.data, today);
  const from = d ? addDays(d.lmp, -14) : "0000";
  const to = d ? addDays(p.data.outcome_on || d.edd, 70) : "9999";
  const mine = <T extends { patient_id: string; pregnancy_id?: string }>(xs: Rec<T>[], date: (x: T) => string) =>
    xs.filter((x) => x.data.patient_id === p.data.patient_id && (x.data.pregnancy_id ? x.data.pregnancy_id === p.id : date(x.data) >= from && date(x.data) <= to));
  return {
    visits: w.visits.filter((v) => v.data.pregnancy_id === p.id).map((v) => ({ id: v.id, date: v.data.date })),
    scans: mine(w.scans, (x) => x.date).map((x) => ({ id: x.id, date: x.data.date, type: x.data.type })),
    labs: mine(w.labs, (x) => x.date).map((x) => ({ id: x.id, date: x.data.sample_on || x.data.date, test: x.data.test, status: x.data.status })),
    vaccines: mine(w.vaccines, (x) => x.given_on || x.due_on || "").map((x) => ({ id: x.id, date: x.data.given_on || x.data.due_on, vaccine: x.data.vaccine, status: x.data.status })),
    appointments: w.appointments
      .filter((a) => a.data.patient_id === p.data.patient_id && a.data.start.slice(0, 10) >= from && a.data.start.slice(0, 10) <= to)
      .map((a) => ({ id: a.id, start: a.data.start, status: a.data.status, treatment_id: a.data.treatment_id, provider_id: a.data.provider_id })),
  };
}

export async function pregnancyOf(env: Env, patientId: string): Promise<Rec<Preg> | null> {
  return (await listAll<Preg>(env.DB, "pregnancy", { parent: patientId, status: ["ongoing"], limit: 1 }))[0] ?? null;
}

// ---------- A pregnancy, summed up ----------

export interface PregnancySummary {
  id: string;
  anc_no: string;
  patient_id: string;
  patient_name: string;
  status: string;
  lmp: string;
  edd: string;
  edd_label: string;
  /** Where the due date comes from: the last period or the dating scan. */
  by: "lmp" | "scan";
  week: number;
  day: number;
  /** "20+3". */
  week_label: string;
  /** "20 weeks 3 days". */
  weeks_text: string;
  trimester: 1 | 2 | 3;
  trimester_label: string;
  days_to_go: number;
  risks: string[];
  risk_labels: string[];
  high_risk: boolean;
  doctor_id: string;
  doctor: string;
  next: { id: string; name: string; kind: StepKind; status: string; status_label: string; window_label: string } | null;
  overdue: { id: string; name: string; kind: StepKind; due_by: string }[];
  package: boolean;
  outcome_on: string;
  delivery: string;
}

export function summaryOf(p: Rec<Preg>, steps: TimelineStep[], res: ClinicResources, today: string): PregnancySummary {
  const on = p.data.status === "ongoing" ? today : p.data.outcome_on || today;
  const d = datesOf(p.data, on) as PregnancyDates;
  const nx = p.data.status === "ongoing" ? nextStep(steps) : null;
  return {
    id: p.id,
    anc_no: p.data.anc_no,
    patient_id: p.data.patient_id,
    patient_name: p.data.patient_name,
    status: p.data.status,
    lmp: d?.lmp ?? "",
    edd: d?.edd ?? "",
    edd_label: d ? dayLabel(d.edd, today) : "",
    by: d?.by ?? "lmp",
    week: d?.week ?? 0,
    day: d?.day ?? 0,
    week_label: d?.short ?? "",
    weeks_text: d?.label ?? "",
    trimester: d?.trimester ?? 1,
    trimester_label: TRIMESTERS[d?.trimester ?? 1],
    days_to_go: d ? daysBetween(today, d.edd) : 0,
    risks: p.data.risks ?? [],
    risk_labels: riskLabels(p.data.risks),
    high_risk: isHighRisk(p.data),
    doctor_id: p.data.doctor_id,
    doctor: res.providers.find((x) => x.id === p.data.doctor_id)?.data.name ?? "",
    next: nx ? { id: nx.id, name: nx.name, kind: nx.kind, status: nx.status, status_label: nx.status_label, window_label: windowLabel(nx, today) } : null,
    overdue: p.data.status === "ongoing" ? steps.filter((s) => s.status === "overdue").map((s) => ({ id: s.id, name: s.name, kind: s.kind, due_by: s.next_due ?? s.window.to })) : [],
    package: !!p.data.package_invoice_id,
    outcome_on: p.data.outcome_on,
    delivery: p.data.delivery,
  };
}

/** Timelines and summaries for many pregnancies at once. */
export async function timelines(env: Env, pregs: Rec<Preg>[], s?: ObgynSettings, r?: ClinicResources) {
  const [settings, res, world] = await Promise.all([s ?? obgynSettings(env), r ?? resources(env), worldOf(env, pregs)]);
  const now = nowOf(env);
  return pregs.map((p) => {
    const steps = timelineOf(p.data, settings.schedule, evidenceOf(p, world, now.date), now.at);
    return { p, steps, summary: summaryOf(p, steps, res, now.date) };
  });
}

/** A timeline step as the back office shows it: the window, booked and done, in words. */
export function stepView(s: TimelineStep, res: ClinicResources, today: string) {
  const svc = s.service_id ? res.treatments.find((t) => t.id === s.service_id) : undefined;
  const who = (id: string) => res.providers.find((p) => p.id === id)?.data.name ?? "";
  const booked = s.booked ? { ...s.booked, label: `${relativeDay(s.booked.start.slice(0, 10), today)} at ${formatTime(s.booked.start)}`, doctor: who(s.booked.provider_id) } : null;
  const done = s.done.map((x) => ({ ...x, date_label: dayLabel(x.date, today) }));
  const note = [s.count ? `${s.count.done} done` : done.length ? `Done ${done[done.length - 1]!.date_label}` : "", booked ? `Booked: ${booked.label}${booked.doctor ? `, ${booked.doctor}` : ""}` : ""].filter(Boolean).join(". ");
  return {
    ...s,
    done,
    booked,
    window_label: windowLabel(s, today),
    window_from_label: dayLabel(s.window.from, today),
    window_to_label: dayLabel(s.window.to, today),
    next_due_label: s.next_due ? dayLabel(s.next_due, today) : "",
    note,
    service: svc ? { id: svc.id, name: svc.data.name, price: svc.data.price, price_label: money(svc.data.price) } : null,
  };
}

// ---------- The blood pressure flag ----------

/** A visit's blood pressure at or over the clinic's limit: an urgent item for the doctor to review (never a diagnosis). */
export async function flagBp(env: Env, visit: Rec<Visit>, preg: Rec<Preg>, s: ObgynSettings): Promise<{ urgent: true; title: string } | null> {
  if (!bpHigh(visit.data.bp_sys, visit.data.bp_dia, s.bp)) return null;
  const res = await resources(env);
  const doctor = res.providers.find((p) => p.id === preg.data.doctor_id)?.data.name ?? "the doctor";
  const d = datesOf(preg.data, visit.data.date);
  const bp = `${visit.data.bp_sys ?? "?"}/${visit.data.bp_dia ?? "?"}`;
  const title = `Blood pressure ${bp} for ${visit.data.patient_name}${d ? ` at ${d.short} weeks` : ""}: for ${doctor} to review`;
  const extra = [visit.data.urine_protein && visit.data.urine_protein !== "nil" ? `urine protein ${visit.data.urine_protein === "trace" ? "trace" : `${visit.data.urine_protein}+`}` : "", visit.data.swelling === "hands_face" ? "swelling of the hands or face" : ""].filter(Boolean);
  await queueItem(env.DB, {
    kind: "urgent",
    title,
    detail: `Recorded at the visit on ${formatDate(visit.data.date, { weekday: true, noYear: true })}${extra.length ? `, with ${extra.join(" and ")}` : ""}. The clinic's limit is ${s.bp.sys}/${s.bp.dia}. A flag for the doctor's review, not a diagnosis.`,
    urgent: true,
    entity: "pregnancy",
    entity_id: preg.id,
    // A reading from her visit: only roles with Antenatal visits see it in Needs a person (worker/inbox.ts).
    payload: { visit_id: visit.id, patient_id: preg.data.patient_id, bp, module: "antenatal" },
  });
  return { urgent: true, title };
}

// ---------- Form F numbering ----------

/** The next serial in a month's register (F/2026-11/007). */
export async function nextFormF(env: Env, month: string): Promise<{ serial: number; ref_no: string }> {
  const row = await env.DB.prepare("INSERT INTO counters (name, value) VALUES (?, 1) ON CONFLICT (name) DO UPDATE SET value = value + 1 RETURNING value")
    .bind(`formf:${month}`)
    .first<{ value: number }>();
  const serial = row?.value ?? 1;
  return { serial, ref_no: `F/${month}/${String(serial).padStart(3, "0")}` };
}

// ---------- Small things the API and the site share ----------

export async function patientOf(env: Env, id: string): Promise<Rec<PatientFull> | null> {
  return getRec<PatientFull>(env.DB, id, "patient");
}

export const todayIn = (env: Env) => todayOf(env);
