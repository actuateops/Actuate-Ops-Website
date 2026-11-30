// Dental OS: the shapes its own API returns (the chart, plans, notes, lab
// orders, stock), and the clinic core's pieces its pages share
// (src/pages/clinic/kit.tsx), so its pages keep importing from here.

import type { Rec } from "../../../shared/schema.ts";
import type { Appt, Consent, FileRow, Invoice, Patient, Prescription } from "../clinic/kit.tsx";

export * from "../clinic/kit.tsx";

// ---------- What the dental API returns ----------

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

/** GET /api/dental/patients/:id: the clinic core's record, with the dental chart, plans, notes and lab work. */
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

// ---------- Stock ----------

/** "3 boxes", "1 syringe", "12 pcs": a stock count in its unit. */
export function unitText(n: number, unit: string | undefined): string {
  const u = (unit || "pcs").trim();
  const many = Math.abs(n) === 1 || /s$/i.test(u) ? u : /(x|ch|sh)$/i.test(u) ? `${u}es` : `${u}s`;
  return `${n.toLocaleString("en-IN")} ${many}`;
}
