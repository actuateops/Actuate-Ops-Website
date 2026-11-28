// Dental OS: the shapes the dental API returns, and the small pieces its
// pages share: dentists' colours, medical alerts, a clock that keeps up,
// and each appointment's next step (in a fixed slot, so rows never jump).

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { Option, Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { APPOINTMENT_STATUSES, entity } from "../../../shared/entities.ts";
import type { Hours } from "../../../shared/slots.ts";
import { daysBetween, formatDate, formatTime, hhmm, minutesOf, relativeDay, weekdayKey } from "../../../shared/dates.ts";
import { post } from "../../lib/api.ts";
import { useAction } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";

// ---------- What the API returns ----------

export interface Appt {
  patient_id: string;
  patient_name: string;
  provider_id: string;
  chair_id: string;
  treatment_id: string;
  treatment_name: string;
  start: string;
  end: string;
  status: string;
  source: string;
  notes: string;
  reminded_at?: string;
  review_asked?: boolean;
}

export interface Provider {
  name: string;
  kind: string;
  colour: string;
  hours?: Hours | null;
  active: boolean;
  payout?: number | null;
  specialty?: string;
  phone?: string;
  reg_no?: string;
}

export interface Chair {
  name: string;
  active: boolean;
}

export interface Treatment {
  name: string;
  duration: number;
  price: number;
  tax: number | null;
  recall_months: number | null;
  category: string;
  active: boolean;
}

export interface Patient {
  code: string;
  name: string;
  phone: string;
  whatsapp: boolean;
  gender: string;
  dob: string;
  language: string;
  alert: string;
  allergies: string[];
  conditions: string[];
  medicines: string[];
  email: string;
  family: string;
  address: string;
  referred_by: string;
  notes: string;
  last_visit: string;
  recall_due: string;
  status: string;
}

export interface ChartEntry {
  patient_id: string;
  tooth: string;
  surfaces: string[];
  kind: string;
  condition: string;
  note: string;
  date: string;
  provider_id: string;
}

export interface PlanItem {
  id?: string;
  tooth: string;
  treatment_id: string;
  desc: string;
  price: number | null;
  visit: number | null;
  status: string;
}

export interface Plan {
  patient_id: string;
  title: string;
  date: string;
  items: PlanItem[];
  discount: number | null;
  notes: string;
  status: string;
}

export interface Visit {
  patient_id: string;
  provider_id: string;
  appointment_id: string;
  date: string;
  complaint: string;
  findings: string;
  procedures: { id?: string; tooth: string; desc: string }[];
  notes: string;
  next: string;
}

export interface RxItem {
  id?: string;
  drug: string;
  dose: string;
  frequency: string;
  days: number | null;
  notes: string;
}

export interface Prescription {
  patient_id: string;
  provider_id: string;
  date: string;
  items: RxItem[];
  advice: string;
}

export interface Consent {
  patient_id: string;
  form: string;
  text: string;
  signed_name: string;
  signed_on: string;
}

export interface LabOrder {
  patient_id: string;
  patient_name: string;
  work: string;
  material: string;
  tooth: string;
  shade: string;
  lab: string;
  sent_on: string;
  due_on: string;
  received_on: string;
  cost: number | null;
  notes: string;
  status: string;
}

export interface StockItem {
  name: string;
  category: string;
  unit: string;
  qty: number | null;
  reorder_at: number | null;
  supplier: string;
  cost: number | null;
  notes: string;
}

export interface StockMove {
  item_id: string;
  date: string;
  qty: number;
  reason: string;
  note: string;
}

export interface Invoice {
  number: string;
  party_entity: string;
  party_id: string;
  party_name: string;
  party_phone: string;
  link_id: string;
  date: string;
  due_date: string;
  items: { desc: string; qty: number; rate: number; tax?: number | null }[];
  discount: number | null;
  paid: number | null;
  status: string;
}

export interface FileRow {
  id: string;
  name: string;
  type: string;
  size: number;
  created_at: string;
}

export interface CalendarData {
  day: string;
  providers: Rec<Provider>[];
  chairs: Rec<Chair>[];
  treatments: Rec<Treatment>[];
  appointments: Rec<Appt>[];
  hours: Hours;
  step: number;
}

export interface Slot {
  start: string;
  end: string;
  provider_id: string;
  chair_id: string | null;
}

export interface PatientData {
  patient: Rec<Patient>;
  appointments: Rec<Appt>[];
  chart: Rec<ChartEntry>[];
  plans: Rec<Plan>[];
  visits: Rec<Visit>[];
  prescriptions: Rec<Prescription>[];
  consents: Rec<Consent>[];
  labs: Rec<LabOrder>[];
  invoices: Rec<Invoice>[];
  files: FileRow[];
  conversation: string | null;
  due: number;
}

// ---------- Labels from the record model ----------

export const optionsOf = (ent: string, key: string): Option[] => entity(ent)?.fields.find((f) => f.key === key)?.options ?? [];
export const statusesOf = (ent: string): Option[] => entity(ent)?.statuses ?? [];
export const labelOf = (ent: string, key: string, value: unknown) => optionLabel(optionsOf(ent, key), value);

/** Appointments that hold the dentist and the chair. */
export const LIVE = ["booked", "confirmed", "arrived", "in_chair"];

// ---------- Dates, ages and times ----------

export function ageOf(dob: string | null | undefined, today: string): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  let age = Number(today.slice(0, 4)) - Number(dob.slice(0, 4));
  if (today.slice(5) < dob.slice(5)) age--;
  return age >= 0 && age < 130 ? age : null;
}

/** Minutes from one local date-time to another. */
export const minutesBetween = (start: string, end: string) => daysBetween(start.slice(0, 10), end.slice(0, 10)) * 1440 + minutesOf(end.slice(11, 16)) - minutesOf(start.slice(11, 16));

export const timeRange = (start: string, end: string) => `${formatTime(start)} to ${formatTime(end)}`;

/** "Today, Sat 28 Nov", "Tomorrow, Sun 29 Nov" or "Mon 30 Nov". */
export function dayLabel(day: string, today: string): string {
  const rel = relativeDay(day, today);
  const date = formatDate(day, { weekday: true, noYear: day.slice(0, 4) === today.slice(0, 4) });
  return rel === date ? date : `${rel}, ${date}`;
}

/** Does an appointment overlap [from, to) minutes on its day? */
export const overlaps = (a: Appt, from: number, to: number) => {
  const s = minutesOf(a.start.slice(11, 16));
  const e = a.end.slice(0, 10) === a.start.slice(0, 10) ? minutesOf(a.end.slice(11, 16)) : 1440;
  return s < to && from < e;
};

/** The clinic's open hours on a day. */
export const clinicRanges = (hours: Hours | undefined | null, day: string): [string, string][] => hours?.[weekdayKey(day)] ?? [];

/** A dentist's working minutes on a day, inside the clinic's hours. A dentist with their own hours works only the days listed. */
export function dentistRanges(p: Provider, clinic: [string, string][], day: string): [number, number][] {
  const own = p.hours ? (p.hours[weekdayKey(day)] ?? []) : clinic;
  const out: [number, number][] = [];
  for (const [a0, a1] of own)
    for (const [b0, b1] of clinic) {
      const s = Math.max(minutesOf(a0), minutesOf(b0));
      const e = Math.min(minutesOf(a1), minutesOf(b1));
      if (s < e) out.push([s, e]);
    }
  return out.sort((x, y) => x[0] - y[0]);
}

/** Now, as the clinic's wall clock, kept up to date every half minute. */
export function useNow() {
  const boot = useBoot();
  const base = useMemo(() => ({ at: boot.now, ms: Date.now() }), [boot.now]);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const minutes = Math.min(24 * 60 - 1, minutesOf(base.at.slice(11, 16)) + Math.floor((Date.now() - base.ms) / 60_000));
  const date = base.at.slice(0, 10);
  return { date, minutes, time: hhmm(minutes), at: `${date}T${hhmm(minutes)}` };
}

// ---------- Dentists and alerts ----------

export const dentistStyle = (colour: string | undefined): CSSProperties => ({ ["--dentist" as string]: colour || "var(--brand)" });

export function DentistDot({ colour }: { colour: string | undefined }) {
  return <span className="dn-dot" style={dentistStyle(colour)} aria-hidden="true" />;
}

/** A medical alert in red, wherever the patient appears. */
export function AlertText({ text, compact }: { text: string; compact?: boolean }) {
  if (!text) return null;
  return (
    <span className="dn-alert" data-compact={compact || undefined} title={compact ? text : undefined}>
      <Icon name="alert" />
      <span className="sr-only">Medical alert: </span>
      <span className="dn-alert__text">{text}</span>
    </span>
  );
}

// ---------- An appointment's next step ----------

export interface Step {
  status: string;
  label: string;
}

/** The one next step: the day's flow today, a confirmation ahead of time, or tidying up a past day. */
export function nextStep(a: Appt, today: string): Step | null {
  const day = a.start.slice(0, 10);
  if (day === today) {
    if (a.status === "booked" || a.status === "confirmed") return { status: "arrived", label: "Arrived" };
    if (a.status === "arrived") return { status: "in_chair", label: "Into the chair" };
    if (a.status === "in_chair") return { status: "done", label: "Finish visit" };
    return null;
  }
  if (day > today) return a.status === "booked" ? { status: "confirmed", label: "Mark confirmed" } : null;
  return LIVE.includes(a.status) ? { status: "done", label: "Mark done" } : null;
}

/** A booked patient who hasn't come, once their time has passed. */
export const canNoShow = (a: Appt, nowAt: string) => (a.status === "booked" || a.status === "confirmed") && a.start < nowAt;

export function statusMessage(name: string, status: string): string {
  switch (status) {
    case "arrived":
      return `${name} is here and waiting`;
    case "in_chair":
      return `${name} is in the chair`;
    case "done":
      return `Visit finished for ${name}`;
    case "no_show":
      return `${name} marked as a no-show`;
    case "confirmed":
      return `${name}'s appointment is confirmed`;
    case "cancelled":
      return `${name}'s appointment is cancelled`;
    case "booked":
      return `${name}'s appointment is back to booked`;
    default:
      return `${name}: ${optionLabel(APPOINTMENT_STATUSES, status).toLowerCase()}`;
  }
}

/** Changes an appointment's status, with Undo on the confirmation. */
export function useApptStatus() {
  const toast = useToast();
  const m = useAction((v: { id: string; status: string }) => post<Rec<Appt>>(`/dental/appointments/${v.id}/status`, { status: v.status }));
  const set = async (a: Rec<Appt>, status: string, undo = true): Promise<boolean> => {
    const prev = a.data.status;
    try {
      await m.mutateAsync({ id: a.id, status });
      toast(statusMessage(a.data.patient_name, status), "info", undo && prev !== status ? { label: "Undo", run: () => void set(a, prev, false) } : undefined);
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't change the appointment.", "error");
      return false;
    }
  };
  return { set, pendingId: m.isPending ? (m.variables?.id ?? null) : null, pendingStatus: m.isPending ? (m.variables?.status ?? null) : null };
}

export type ApptStatusApi = ReturnType<typeof useApptStatus>;

/**
 * The next step and No-show, each in a slot of its own width that's kept
 * even when empty, so a list of appointments lines up and never jumps.
 */
export function ApptActions({ appt, today, nowAt, api }: { appt: Rec<Appt>; today: string; nowAt: string; api: ApptStatusApi }) {
  const step = nextStep(appt.data, today);
  const noShow = appt.data.start.slice(0, 10) === today && canNoShow(appt.data, nowAt);
  const busy = api.pendingId === appt.id;
  const name = appt.data.patient_name;
  return (
    <div className="dn-acts">
      <span className="dn-acts__main">
        {step && (
          <Button size="small" busy={busy && api.pendingStatus === step.status} disabled={busy} aria-label={`${step.label}: ${name}`} onClick={() => void api.set(appt, step.status)}>
            {step.label}
          </Button>
        )}
      </span>
      <span className="dn-acts__side">
        {noShow && (
          <Button size="small" variant="quiet" busy={busy && api.pendingStatus === "no_show"} disabled={busy} aria-label={`No-show: ${name}`} onClick={() => void api.set(appt, "no_show")}>
            No-show
          </Button>
        )}
      </span>
    </div>
  );
}

/** "3 boxes", "1 syringe", "12 pcs": a stock count in its unit. */
export function unitText(n: number, unit: string | undefined): string {
  const u = (unit || "pcs").trim();
  const many = Math.abs(n) === 1 || /s$/i.test(u) ? u : /(x|ch|sh)$/i.test(u) ? `${u}es` : `${u}s`;
  return `${n.toLocaleString("en-IN")} ${many}`;
}

/** "Dr Ananya Rao" → "Ananya" (for tight spaces). */
export const shortName = (name: string) => name.replace(/^(dr|mr|mrs|ms)\.?\s+/i, "").split(/\s+/)[0] ?? name;

/** A count beside a tab's name. */
export function TabLabel({ text, n }: { text: string; n?: number }) {
  return (
    <span className="dn-tab">
      {text}
      {n ? <span className="dn-tab__n">{n}</span> : null}
    </span>
  );
}
