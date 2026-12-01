// OB/GYN OS's website types: the due date and the clinic's schedule, danger
// signs, the PCPNDT answer, doctors, prices and packages, plain-words notes,
// the site's live data and a patient's own page. The clinic core's (free
// times, hours, bookings, visits, prescriptions) are in shared/clinic/
// site.ts. Card types start with "obgyn_" so they never clash with another
// product's.
//
// A patient's page opens in two steps: the link from WhatsApp gives a
// locked page, and her date of birth opens the rest (worker/products/obgyn/
// site.ts has the routes).

import type { Brand } from "../../api.ts";
import type { Contact, InvoiceItem, Money, SiteAction } from "../../site.ts";
import type { HoursDay, PrescriptionsCard, SlotOption, VisitItem } from "../../clinic/site.ts";
import type { StepKind, StepStatus } from "./pregnancy.ts";

declare module "../../site.ts" {
  interface SiteContent {
    /** OB/GYN OS only: scans, tests and visits in plain words. */
    obgyn_explain?: ObgynExplain[];
  }
  interface LeadKinds {
    callback: true;
    /** OB/GYN OS: "ask the desk to check my policy" for a cashless delivery. */
    insurance: true;
  }
  interface SiteCards {
    obgyn_due: ObgynDueCard;
    obgyn_danger: ObgynDangerCard;
    obgyn_pcpndt: ObgynLawCard;
    obgyn_doctor: ObgynDoctorCard;
    obgyn_prices: ObgynPricesCard;
    obgyn_packages: ObgynPackagesCard;
    obgyn_explain: ObgynExplainCard;
    obgyn_reports: ObgynReportsCard;
    obgyn_vaccines: ObgynVaccinesCard;
  }
  interface SiteBlocks {
    obgyn: SiteObgyn;
  }
  interface MePages {
    obgyn: MeObgyn;
  }
}

/** A scan, test or visit in plain words, keyed by what it is ("nt", "gtt", "pap"...), with a short Hindi version. */
export interface ObgynExplain {
  key: string;
  title: string;
  text: string;
  hi: string;
}

// ---------- The schedule as a visitor or a patient sees it ----------

export interface StepItem {
  id: string;
  name: string;
  kind: StepKind;
  /** "18 to 22 weeks", "Until 28 weeks", "6 weeks after the birth". */
  weeks_label: string;
  from: string;
  to: string;
  /** "Now, until Wed 9 Dec", "Wed 23 Dec to Wed 20 Jan", "From Wed 20 Jan". */
  window_label: string;
  /** For someone working out dates on the site: past, now or later. On her own page: from her records. */
  status: "past" | "now" | StepStatus;
  status_label: string;
  /** Her page: "3 done. Booked: Sat 12 Dec at 11 am, Dr Meera Kulkarni". */
  note: string;
  /** Her page: the appointment booked for it. */
  booked: VisitItem | null;
  service: { id: string; name: string; price: number; price_label: string } | null;
}

export interface ObgynDueCard {
  type: "obgyn_due";
  title: string;
  lmp: string;
  lmp_label: string;
  edd: string;
  /** "Wednesday 14 April 2027". */
  edd_label: string;
  week: number;
  day: number;
  /** "20 weeks 3 days". */
  label: string;
  trimester: 1 | 2 | 3;
  trimester_label: string;
  /** 0 to 1 of the 40 weeks. */
  progress: number;
  /** "Counted as 280 days from your last period." */
  counted: string;
  next: StepItem | null;
  steps: StepItem[];
  note: string;
  actions: SiteAction[];
}

export interface ObgynDangerCard {
  type: "obgyn_danger";
  title: string;
  text: string;
  /** What she wrote about, in her terms: "bleeding", "the baby moving less". */
  reasons: string[];
  contact: Contact;
  /** "The labour room is open 24 hours." */
  labour_room: string;
  /** If she can't get through. */
  note: string;
  actions: SiteAction[];
}

export interface ObgynLawCard {
  type: "obgyn_pcpndt";
  title: string;
  text: string;
  /** "The PCPNDT Act". */
  law: string;
  actions: SiteAction[];
}

export interface ObgynDoctorCard {
  type: "obgyn_doctor";
  id: string;
  name: string;
  specialty_label: string;
  /** "Pregnancy care, high-risk pregnancy, deliveries". */
  focus: string;
  kind: "in_house" | "visiting";
  /** A visiting doctor's days: "Tuesdays, Thursdays and Saturdays, 10 am to 1 pm". */
  days_label: string;
  visit: { treatment_id: string; name: string; duration_label: string; price_label: string } | null;
  /** Why this doctor, in plain words. */
  reason: string;
  next: SlotOption | null;
  /** "This isn't a diagnosis..." */
  note: string;
  actions: SiteAction[];
}

export interface ObgynPriceItem {
  id: string;
  name: string;
  category: string;
  price: number;
  price_label: string;
  duration: number;
  duration_label: string;
  /** From the schedule, when it has a place in it: "11 to 14 weeks". */
  weeks_label: string;
  /** Its plain-words note (SiteContent.obgyn_explain's key: "nt", "gtt", "pap"), or "" without one. */
  key: string;
}

export interface ObgynPricesCard {
  type: "obgyn_prices";
  title: string;
  groups: { category: string; label: string; items: ObgynPriceItem[] }[];
  note: string;
  actions: SiteAction[];
}

export interface ObgynPackage {
  id: string;
  name: string;
  /** "2 days, ward bed". */
  includes: string;
  price: number;
  price_label: string;
}

export interface ObgynPackagesCard {
  type: "obgyn_packages";
  title: string;
  items: ObgynPackage[];
  /** Cashless with insurers, from the site's own answer. */
  insurance: string;
  note: string;
  actions: SiteAction[];
}

export interface ObgynExplainCard {
  type: "obgyn_explain";
  key: string;
  title: string;
  text: string;
  hi: string;
  weeks_label: string;
  price_label: string;
  /** For scans in pregnancy: the line about the baby's sex and the law. */
  law: string;
  note: string;
  actions: SiteAction[];
}

export interface ReportItem {
  id: string;
  kind: "scan" | "lab";
  name: string;
  date: string;
  date_label: string;
  /** "ready": she can have it; "waiting": not back yet; "doctor": the doctor goes through it with her. */
  status: "ready" | "waiting" | "doctor";
  status_label: string;
}

export interface ObgynReportsCard {
  type: "obgyn_reports";
  items: ReportItem[];
  note: string;
}

export interface VaccineItem {
  name: string;
  dose_label: string;
  status: "given" | "due" | "later";
  status_label: string;
  date: string;
  date_label: string;
}

export interface ObgynVaccinesCard {
  type: "obgyn_vaccines";
  items: VaccineItem[];
  note: string;
}

// ---------- POST /api/public/site/due-date ----------

export interface DueDateRequest {
  /** The first day of her last period: YYYY-MM-DD, or as typed ("8 July 2026"). */
  lmp?: string;
  /** Or how many weeks she is: { weeks: 12, days: 3 }. */
  weeks?: number;
  days?: number;
}

// ---------- GET /api/public/site: the "obgyn" block ----------

export interface SiteDoctor {
  id: string;
  name: string;
  initials: string;
  specialty: string;
  specialty_label: string;
  focus: string;
  kind: "in_house" | "visiting";
  /** Visiting doctors: the days they come, e.g. ["tue", "thu", "sat"]. */
  days: string[];
  days_label: string;
  /** The visit their next free time is for. */
  visit: { treatment_id: string; name: string; duration: number; price_label: string } | null;
  next: SlotOption | null;
}

export interface SiteObgyn {
  doctors: SiteDoctor[];
  /** The next free time with each doctor, soonest first. */
  board: SlotOption[];
  prices: ObgynPricesCard["groups"];
  /** Scans and tests in the schedule, with their weeks and prices, for the "Scans and tests" list. */
  scans_tests: ObgynPriceItem[];
  packages: ObgynPackage[];
  hours: HoursDay[];
  hours_text: string;
  open: { open_now: boolean; label: string; until: string | null; next: string | null };
  labour_room: { open: true; label: string; text: string };
  /** The clinic's schedule, for the due-date tool. */
  schedule: { id: string; name: string; kind: StepKind; from: number; to: number; every: number | null; after_birth: boolean; weeks_label: string; service: { id: string; name: string; price_label: string } | null }[];
  /** "Counted as 280 days from the first day of the last period." */
  rule: string;
  insurance: string;
  /** The line about the baby's sex and the law, shown wherever scans are offered. */
  law: string;
}

// ---------- GET /api/public/me/:token: a patient's page ----------

export interface PregnancyPage {
  id: string;
  week: number;
  day: number;
  label: string;
  trimester: 1 | 2 | 3;
  trimester_label: string;
  progress: number;
  lmp: string;
  lmp_label: string;
  edd: string;
  edd_label: string;
  counted: string;
  doctor: string;
  steps: StepItem[];
  next: StepItem | null;
  /** This week's note from the clinic, when she asked for them. */
  week_note: string | null;
}

export interface MeObgyn {
  product: "obgyn";
  first_name: string;
  /** True until she gives her date of birth (POST /api/public/me/:token/obgyn/open): then everything below is filled in. */
  locked: boolean;
  /** What opens the page: her date of birth, or a call to the clinic when it isn't on her records. */
  check: { kind: "dob" | "call"; label: string; hint: string } | null;
  pregnancy: PregnancyPage | null;
  /** After a birth: the check about six weeks later. */
  postnatal: StepItem | null;
  upcoming: VisitItem[];
  recent: VisitItem[];
  reports: ReportItem[];
  prescriptions: PrescriptionsCard["items"];
  vaccines: VaccineItem[];
  invoices: InvoiceItem[];
  balance: Money;
  /** The WhatsApp reminder for her next visit, as it will be sent (when and where only), or null without one. */
  reminder: { when_label: string; text: string } | null;
  /** That reminders never name a test, a scan or a condition. */
  reminder_rule: string;
  /** The line about the baby's sex and the law, for the scans in her schedule ("" while locked). */
  law: string;
}

/** POST /api/public/me/:token/obgyn/open. */
export interface OpenRequest {
  /** YYYY-MM-DD, or DD/MM/YYYY. */
  dob: string;
}

export interface OpenResponse {
  ok: true;
  /** Send it back with every request about her page (obgyn/page, obgyn/ask, obgyn/appointments/:id/cancel). */
  key: string;
  /** The key works until the end of this day (YYYY-MM-DD). */
  key_expires: string;
  page: MeObgyn & { brand: Brand; contact: Contact; expires: string; suggestions: string[] };
}

/**
 * POST /api/public/me/:token/obgyn/appointments/:id/cancel, for a visit on her page with `can_cancel`.
 * Answers { ok, reply, appointment: VisitItem }; 401 when the key has lapsed, 404 for a visit that isn't hers,
 * 409 when it has started or is already cancelled. The front desk gets a follow-up and she gets a WhatsApp.
 */
export interface CancelRequest {
  key: string;
  /** Optional, up to 300 characters. */
  reason?: string;
}
