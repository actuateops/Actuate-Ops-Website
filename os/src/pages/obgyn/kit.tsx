// OB/GYN OS in the app: the shapes its API returns (worker/products/obgyn/,
// all under /api/obgyn/), the clinic core's pieces its pages share
// (src/pages/clinic/kit.tsx, re-exported here), and small parts of its own:
// a pregnancy's week, risk flags, codes with a copy icon, the schedule's
// statuses in colour, and what the signed-in role may see. Nothing here has
// a place for the baby's sex: the PCPNDT Act forbids recording it.

import { Fragment, useEffect, type ReactNode } from "react";
import { Link, NavLink, useSearchParams } from "react-router";
import type { Rec, Tone } from "../../../shared/schema.ts";
import { optionTone } from "../../../shared/schema.ts";
import { formatDate, formatMonth, nextMonth, prevMonth } from "../../../shared/dates.ts";
import { IconButton } from "../../components/IconButton.tsx";
import { RISKS } from "../../../shared/products/obgyn/entities.ts";
import type { StepKind, StepStatus } from "../../../shared/products/obgyn/pregnancy.ts";
import { useCan } from "../../app/boot.tsx";
import { Badge, CopyButton } from "../../components/ui.tsx";
import type { Appt, Invoice, PatientBasics, Provider, Treatment } from "../clinic/kit.tsx";

export * from "../clinic/kit.tsx";

// ---------- Records as OB/GYN OS keeps them ----------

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
}

export interface AncVisit {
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

export interface Missing {
  field: string;
  label: string;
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
  missing: Missing[] | null;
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

export interface ConsultNote {
  patient_id: string;
  patient_name: string;
  provider_id: string;
  appointment_id: string;
  date: string;
  reason: string;
  complaint: string;
  history: string;
  findings: string;
  plan: string;
  next: string;
}

/** A service as the price list keeps it, with who gives it and the rooms it needs (a scan: the radiologist, in the ultrasound room). */
export type Service = Treatment & { providers?: string[]; rooms?: string[] };

// ---------- What the API returns ----------

/** A pregnancy summed up: GET /pregnancies, and wherever a pregnancy is listed. */
export interface Summary {
  id: string;
  anc_no: string;
  patient_id: string;
  patient_name: string;
  status: string;
  lmp: string;
  edd: string;
  edd_label: string;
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
  next: { id: string; name: string; kind: StepKind; status: StepStatus; status_label: string; window_label: string } | null;
  overdue: { id: string; name: string; kind: StepKind; due_by: string }[];
  package: boolean;
  outcome_on: string;
  delivery: string;
}

/** One step of a pregnancy's timeline, as the back office shows it. */
export interface StepView {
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
  done: { date: string; entity: string; id: string; date_label: string }[];
  booked: { appointment_id: string; start: string; provider_id: string; label: string; doctor: string } | null;
  next_due: string | null;
  count: { done: number; expected: number } | null;
  service_id: string;
  record: string;
  window_label: string;
  window_from_label: string;
  window_to_label: string;
  next_due_label: string;
  note: string;
  service: { id: string; name: string; price: number; price_label: string } | null;
}

export interface FormFLink {
  id: string;
  ref_no: string;
  status: string;
  missing: Missing[];
}

export type VisitRow = Rec<AncVisit> & { doctor: string };
export type ScanRow = Rec<Scan> & { type_label: string; doctor?: string; form_f?: FormFLink | null };
export type LabRow = Rec<Lab> & { test_label: string; status_label: string };
export type VaxRow = Rec<Vax> & { vaccine_label: string; status_label: string };
export type AdmissionRow = Rec<Admission> & { bed_label: string; reason_label: string };
export type ApptWithDoctor = Rec<Appt> & { doctor: string };

export interface Dates {
  lmp: string;
  edd: string;
  by: "lmp" | "scan";
  days: number;
  week: number;
  day: number;
  label: string;
  short: string;
  trimester: 1 | 2 | 3;
  progress: number;
  edd_lmp: string;
  edd_scan: string;
  edd_label: string;
  lmp_label: string;
  trimester_label: string;
  days_to_go: number;
}

/** GET /pregnancies/:id. Each part is null for a role that may not read it (the front desk sees the dates and the schedule). */
export interface PregnancyData {
  pregnancy: Rec<Preg>;
  summary: Summary;
  patient: { id: string; code: string; name: string; phone: string; dob: string; age: number | null; alert: string; language: string };
  dates: Dates | null;
  timeline: StepView[];
  visits: VisitRow[] | null;
  vitals: {
    weight: { date: string; week: string; value: number }[];
    bp: { date: string; week: string; sys: number; dia: number | null; high: boolean }[];
    fundal: { date: string; week: string; value: number }[];
    limit: { sys: number; dia: number };
  } | null;
  scans: ScanRow[] | null;
  labs: LabRow[] | null;
  vaccines: VaxRow[] | null;
  admissions: AdmissionRow[] | null;
  appointments: { upcoming: ApptWithDoctor[]; past: ApptWithDoctor[] };
  invoices: Rec<Invoice>[] | null;
  labels: { status: string; delivery: string };
}

export interface ScreeningRow {
  patient_id: string;
  patient_name: string;
  last: { id: string; test: string; test_label: string; date: string; date_label: string };
  due_on: string;
  due_label: string;
  recalled_on: string | null;
  pregnant: boolean;
}

/** GET /patients/:id: the clinic core's record and hers. Each part is null for a role that may not read it. */
export interface ObgynPatient extends PatientBasics {
  pregnancies: Summary[];
  current: Summary | null;
  scans: (Rec<Scan> & { type_label: string })[] | null;
  labs: LabRow[] | null;
  vaccines: VaxRow[] | null;
  notes: Rec<ConsultNote>[] | null;
  admissions: Rec<Admission>[] | null;
  screening: ScreeningRow | null;
}

/** GET /beds: every bed, who's in it, since when and why. */
export interface Bed {
  id: string;
  name: string;
  kind: "labour" | "ward" | "private";
  active: boolean;
  kind_label: string;
  free: boolean;
  admission: {
    id: string;
    ip_no: string;
    patient_id: string;
    patient_name: string;
    reason: string;
    reason_label: string;
    since: string;
    since_label: string;
    days: number;
    doctor: string;
    pregnancy: { id: string; status: string; week_label: string; delivered_on: string; delivery: string } | null;
  } | null;
}

export interface BedBoard {
  beds: Bed[];
  counts: { total: number; occupied: number; free: number };
}

// ---------- Who may see what ----------

/**
 * The signed-in role's reach, from its modules. The front desk sees a
 * pregnancy's dates and schedule but no clinical detail (risk flags, notes,
 * vitals, results), so those are hidden, never just greyed out. Clinical
 * decisions (marking a result seen) stay with the doctor: the roles that
 * may change a pregnancy's record.
 */
export function useAccess() {
  const can = useCan();
  return {
    /** Risk flags, history, notes and vitals. */
    clinical: can("antenatal") || can("clinical"),
    visits: can("antenatal"),
    recordVisits: can("antenatal", "edit"),
    pregnancyEdit: can("pregnancy", "edit"),
    scans: can("scans"),
    scansEdit: can("scans", "edit"),
    labs: can("labs"),
    labsEdit: can("labs", "edit"),
    /** A doctor's call: marking an abnormal result seen. */
    doctor: can("pregnancy", "edit") && can("labs", "edit"),
    notes: can("clinical"),
    notesEdit: can("clinical", "edit"),
    maternity: can("maternity"),
    maternityEdit: can("maternity", "edit"),
    book: can("calendar", "edit"),
    calendar: can("calendar"),
    billing: can("billing"),
    billEdit: can("billing", "edit"),
  };
}

export type Access = ReturnType<typeof useAccess>;

// ---------- Small pieces ----------

/** "Sat 28 Nov", with the year only when it isn't this year's. */
export const shortDate = (d: string | null | undefined, today: string) => (d ? formatDate(d, { noYear: d.slice(0, 4) === today.slice(0, 4) }) : "");
export const dayDate = (d: string | null | undefined, today: string) => (d ? formatDate(d, { weekday: true, noYear: d.slice(0, 4) === today.slice(0, 4) }) : "");

/** "Sneha Patil" → "Sneha". */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** Her week of pregnancy: "20+3 weeks". */
export function WeekBadge({ label, title }: { label: string; title?: string }) {
  if (!label) return null;
  return (
    <span className="og-week" title={title}>
      <span className="og-week__n">{label}</span>
      <span className="og-week__w">weeks</span>
    </span>
  );
}

/** Risk flags in their colours, for the roles that may see clinical detail. */
export function RiskBadges({ risks, labels, compact, high }: { risks?: string[]; labels: string[]; compact?: boolean; high?: boolean }) {
  const a = useAccess();
  if (!a.clinical || (!labels.length && !high)) return null;
  if (compact || !labels.length)
    return (
      <span className="og-risk" title={labels.length ? labels.join(", ") : undefined}>
        <Badge tone="bad" dot>
          High risk
        </Badge>
        {labels.length > 0 && <span className="sr-only">: {labels.join(", ")}</span>}
      </span>
    );
  return (
    <span className="og-tags">
      {labels.map((l, i) => (
        <Badge key={l} tone={risks?.[i] ? optionTone(RISKS, risks[i]) : "bad"}>
          {l}
        </Badge>
      ))}
    </span>
  );
}

/**
 * A code (ANC no., Form F no., IP no., PCPNDT registration) with a copy
 * icon beside it. In a narrow place a long one breaks after a slash
 * ("PMC/PCPNDT/" then "0147/2019"), never mid-number.
 */
export function Code({ value, label }: { value: string; label: string }) {
  if (!value) return null;
  return (
    <span className="og-code">
      <span className="og-code__v">
        {value.split("/").map((part, i, all) => (
          <Fragment key={i}>
            <span className="og-nowrap">{i < all.length - 1 ? `${part}/` : part}</span>
            {i < all.length - 1 && <wbr />}
          </Fragment>
        ))}
      </span>
      <CopyButton value={value} label={`Copy the ${label}`} />
    </span>
  );
}

/**
 * A line of facts with dots between them ("ANC-0001 · 28 years · Dr Meera
 * Kulkarni"). Each fact is wrapped, so a link's underline and focus ring
 * leave the dot alone, and a fact that starts a new line has no dot.
 */
export function Facts({ items, className }: { items: ReactNode[]; className?: string }) {
  const shown = items.filter((x) => x !== null && x !== undefined && x !== false && x !== "");
  if (!shown.length) return null;
  return (
    <span className={className ? `og-facts ${className}` : "og-facts"}>
      {shown.map((x, i) => (
        <span key={i} className="og-fact">
          {x}
        </span>
      ))}
    </span>
  );
}

export const STEP_TONE: Record<StepStatus, Tone> = { done: "good", booked: "info", due: "brand", overdue: "bad", later: "neutral", missed: "neutral", skipped: "neutral" };

export function StepStatusBadge({ status, label }: { status: StepStatus; label: string }) {
  return (
    <Badge tone={STEP_TONE[status]} dot={status !== "later" && status !== "skipped"}>
      {label}
    </Badge>
  );
}

export const KIND_WORD: Record<StepKind, string> = { visit: "Visit", scan: "Scan", test: "Test", vaccine: "Vaccine" };

/** A step's kind beside its name, only when the name doesn't say it already: "Postnatal check" gets "Visit", "Dating scan" nothing. */
export function kindNote(name: string, kind: StepKind): string {
  const word = KIND_WORD[kind];
  return new RegExp(`\\b${word}s?\\b`, "i").test(name) ? "" : word;
}

/** "Today at 5 pm" mid-sentence: "today at 5 pm". Dates keep their capitals. */
export const midSentence = (label: string) => label.replace(/^(Today|Tomorrow|Yesterday)\b/, (w) => w.toLowerCase());

/** "Booked for Sat 26 Dec at 11 am with Dr Meera Kulkarni". */
export const bookedText = (b: { label: string; doctor: string }) => `Booked for ${midSentence(b.label)}${b.doctor ? ` with ${b.doctor}` : ""}`;

/**
 * On a phone a page's tabs scroll sideways, so a page opened on a later tab
 * (?tab=bills) would have the chosen one out of sight. Put this after the
 * tabs: it brings the chosen tab into the strip's view (the page itself
 * doesn't move) when the page opens and whenever the tab changes. It
 * renders nothing.
 */
export function TabInView() {
  const [params] = useSearchParams();
  const tab = params.get("tab") ?? "";
  useEffect(() => {
    const el = document.querySelector<HTMLElement>('.tabs__tab[aria-selected="true"]');
    const list = el?.parentElement;
    if (!el || !list || list.scrollWidth <= list.clientWidth) return;
    const r = el.getBoundingClientRect();
    const box = list.getBoundingClientRect();
    if (r.left < box.left || r.right > box.right) list.scrollLeft += r.left - box.left - 16;
  }, [tab]);
  return null;
}

/** A sub-heading with a line under it, inside a card. */
export function Part({ title, children, end }: { title: string; children: ReactNode; end?: ReactNode }) {
  return (
    <div className="og-part">
      <div className="og-part__head">
        <p className="og-part__title">{title}</p>
        {end}
      </div>
      {children}
    </div>
  );
}

/** A link styled as a card's footer link ("All lab tests →"). */
export function CardLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="og-cardlink">
      {children}
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5" />
      </svg>
    </Link>
  );
}

/** The doctors who see patients themselves: not the nurse, the radiologist or the allied staff. */
const NOT_DOCTORS = ["nurse", "radiologist", "sonologist", "lactation_consultant", "dietitian", "physiotherapist", "anaesthetist", "paediatrician"];
export const isTreatingDoctor = (p: Rec<Provider>) => !NOT_DOCTORS.includes(p.data.specialty ?? "");
export const isRadiologist = (p: Rec<Provider>) => ["radiologist", "sonologist", "fetal_medicine_specialist"].includes(p.data.specialty ?? "");

/** A number typed into a box ("64.2") as the API takes it: null when empty. */
export const numOrNull = (s: string): number | null => {
  const t = s.replace(/,/g, "").trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};
export const numText = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

// ---------- Scans and Form F ----------

/** Scans and Form F's three pages, as tabs that are links. */
export function ScansNav() {
  return (
    <nav className="og-subnav no-print" aria-label="Scans and Form F">
      <NavLink to="/scans" end>
        Scans
      </NavLink>
      <NavLink to="/scans/register">Form F register</NavLink>
      <NavLink to="/scans/report">Monthly report</NavLink>
    </nav>
  );
}

/** ‹ November 2026 ›, never past `max` (this month). */
export function MonthPicker({ value, onChange, max }: { value: string; onChange: (m: string) => void; max: string }) {
  return (
    <div className="og-month">
      <IconButton icon="chevronLeft" label="The month before" onClick={() => onChange(prevMonth(value))} delay={800} />
      <span className="og-month__label" aria-live="polite">
        {formatMonth(value)}
      </span>
      <IconButton icon="chevronRight" label="The month after" disabled={value >= max} onClick={() => onChange(nextMonth(value))} delay={800} />
    </div>
  );
}

/** One row of the Form F register (GET /form-f and the monthly report). */
export interface RegisterRow {
  id: string;
  ref_no: string;
  serial: number | null;
  date: string;
  date_label: string;
  patient_id: string;
  name: string;
  age: number | null;
  relative: string;
  address: string;
  phone: string;
  referred_by: string;
  lmp: string;
  weeks: number | null;
  living_children: number | null;
  indication: string;
  indication_label: string;
  procedure: string;
  procedure_label: string;
  result: string;
  doctor: string;
  woman_declared_on: string;
  doctor_declared_on: string;
  status: string;
  missing: Missing[];
  scan_id: string;
}

export interface RegisterData {
  month: string;
  month_label: string;
  clinic: { name: string; address: string; phone: string; reg_no: string; valid_until: string; authority: string; machines: string };
  rows: RegisterRow[];
  counts: { total: number; complete: number; incomplete: number };
  due: string;
  due_label: string;
  sent: { on: string; by: string } | null;
  problems: string[];
}
