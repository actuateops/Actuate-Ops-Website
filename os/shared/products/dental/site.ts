// Dental OS's website types: prices and estimates, plain-words treatments,
// which dentist to see, urgent care, photos for the dentist, aftercare,
// treatment plans, the site's live data and a patient's own page. The
// clinic core's (free times, hours, bookings, visits) are in
// shared/clinic/site.ts.

import type { Contact, InvoiceItem, Money, SiteAction } from "../../site.ts";
import type { DayCount, HoursDay, PrescriptionsCard, SlotOption, VisitItem } from "../../clinic/site.ts";

declare module "../../site.ts" {
  interface SiteContent {
    /** Dental OS only. */
    aftercare: SiteAftercare[];
    explain: SiteExplain[];
  }
  interface LeadKinds {
    callback: true;
  }
  interface SiteActionKinds {
    /** The photo upload, then POST /api/public/site/photo. */
    photo: { kind: "photo"; label: string };
    /** POST /api/public/site/estimate with these treatments. */
    estimate: { kind: "estimate"; label: string; treatment_ids: string[] };
  }
  interface SiteCards {
    price: PriceCard;
    estimate: EstimateCard;
    explain: ExplainCard;
    dentist: DentistCard;
    urgent: UrgentCard;
    photo: PhotoCard;
    aftercare: AftercareCard;
    plans: PlansCard;
  }
  interface AskContext {
    // Dental OS
    treatment_id?: string;
    provider_id?: string;
    day?: string;
    window?: "morning" | "afternoon" | "evening";
    after?: string;
  }
  interface SiteBlocks {
    dental: SiteDental;
  }
  interface MePages {
    dental: MeDental;
  }
}

/** Dental OS: what to do after a kind of treatment, in the clinic's words. */
export interface SiteAftercare {
  /** A treatment category (consultation, preventive, restorative, endodontics...). */
  category: string;
  text: string;
}

/** Dental OS: a kind of treatment in plain words, with a short Hindi line where there is one. */
export interface SiteExplain {
  category: string;
  text: string;
  hi: string;
}

export interface PriceItem {
  id: string;
  name: string;
  category: string;
  category_label: string;
  duration: number;
  duration_label: string;
  price: number;
  price_label: string;
  /** GST %, 0 when exempt. */
  tax: number;
  tax_label: string;
}

export interface PriceCard {
  type: "price";
  title: string;
  items: PriceItem[];
  /** Lowest to highest when the items are alternatives (crowns, for example). */
  range: { low: number; high: number; label: string } | null;
  note: string;
  actions: SiteAction[];
}

export interface EstimateLine {
  treatment_id: string;
  name: string;
  tooth: string;
  price: number;
  price_label: string;
  tax: number;
  tax_amount: number;
  tax_label: string;
  visits: number;
  /** Other materials or options for the same work, priced. */
  alternatives: { treatment_id: string; name: string; price: number; price_label: string }[];
}

export interface ToothInfo {
  /** FDI number, e.g. "36". */
  number: string;
  /** "Lower left first molar". */
  name: string;
  jaw: "upper" | "lower";
  side: "left" | "right";
  area: "front" | "back";
  /** A milk tooth (FDI 51 to 85). */
  child: boolean;
}

export interface EstimateCard {
  type: "estimate";
  title: string;
  lines: EstimateLine[];
  subtotal: Money;
  tax: Money;
  /** The total with the first option of each line. */
  total: Money;
  /** Cheapest to dearest options, when there are alternatives. */
  range: { low: number; high: number; label: string } | null;
  visits: number;
  visits_label: string;
  tooth: (ToothInfo & { usual: { treatment_id: string; name: string; price_label: string }[] }) | null;
  notes: string[];
  actions: SiteAction[];
}

export interface ExplainCard {
  type: "explain";
  category: string;
  category_label: string;
  title: string;
  text: string;
  /** A short Hindi line, or "". */
  hi: string;
  treatments: { id: string; name: string; price_label: string }[];
  actions: SiteAction[];
}

export interface DentistCard {
  type: "dentist";
  id: string;
  name: string;
  specialty: string;
  specialty_label: string;
  kind: "in_house" | "visiting";
  /** For a visiting dentist, the days they come: "Tuesdays and Thursdays, 5 pm to 9 pm". */
  days_label: string;
  /** The visit to book with them. */
  visit: { treatment_id: string; name: string; duration_label: string; price_label: string } | null;
  /** Why this dentist, in plain words. */
  reason: string;
  next: SlotOption | null;
  /** "This isn't a diagnosis..." */
  note: string;
  actions: SiteAction[];
}

export interface UrgentCard {
  type: "urgent";
  title: string;
  text: string;
  /** What made it urgent, in the visitor's terms: "severe pain", "swelling". */
  reasons: string[];
  contact: Contact;
  earliest: SlotOption | null;
  /** When to go to a hospital instead. */
  note: string;
  actions: SiteAction[];
}

export interface PhotoCard {
  type: "photo";
  /** "ask": the upload; "sent": it arrived. */
  state: "ask" | "sent";
  title: string;
  text: string;
  accept: string[];
  max_bytes: number;
  actions: SiteAction[];
}

export interface AftercareCard {
  type: "aftercare";
  items: { category: string; category_label: string; text: string }[];
  /** When to contact the clinic. */
  contact_note: string;
  contact: Contact;
  actions: SiteAction[];
}

export interface PlanItem {
  tooth: string;
  desc: string;
  price: number;
  price_label: string;
  visit: number;
  done: boolean;
}

export interface TreatmentPlan {
  id: string;
  title: string;
  date: string;
  date_label: string;
  status: string;
  status_label: string;
  items: PlanItem[];
  estimate: Money;
  discount: Money | null;
  done: number;
  total: number;
  /** 0 to 1. */
  progress: number;
  notes: string;
}

export interface PlansCard {
  type: "plans";
  items: TreatmentPlan[];
}

export interface EstimateRequest {
  treatment_ids?: string[];
  text?: string;
  /** FDI tooth number, e.g. "36". */
  tooth?: string;
}

// ---------- GET /api/public/site: the "dental" block ----------

export interface SiteDentist {
  id: string;
  name: string;
  specialty: string;
  specialty_label: string;
  kind: "in_house" | "visiting";
  /** Visiting dentists: the days they come, e.g. ["tue", "thu", "sat"]. Empty for full-time dentists. */
  days: string[];
  days_label: string;
  next: SlotOption | null;
}

export interface SiteDental {
  prices: { category: string; label: string; items: PriceItem[] }[];
  dentists: SiteDentist[];
  hours: HoursDay[];
  hours_text: string;
  open: { open_now: boolean; label: string; until: string | null; next: string | null };
  /** The next free times across dentists, like a departures board. */
  board: SlotOption[];
  /** Free times for each of the next 14 days. */
  days: DayCount[];
  /** The visit the board and counts are for. */
  visit: { treatment_id: string; name: string; duration: number } | null;
}

// ---------- GET /api/public/me/:token: a patient's page ----------

export interface MeDental {
  product: "dental";
  first_name: string;
  upcoming: VisitItem[];
  recent: VisitItem[];
  plans: TreatmentPlan[];
  invoices: InvoiceItem[];
  balance: Money;
  prescriptions: PrescriptionsCard["items"];
  aftercare: AftercareCard["items"];
}
