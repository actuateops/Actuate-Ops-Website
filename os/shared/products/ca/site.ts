// CA OS's website types: services and fees, due dates (generic and a
// client's own), GSTIN checks, notices, bills, what's still needed, the
// site's live data and a client's own page.

import type { InvoiceItem, Money, SiteAction } from "../../site.ts";

declare module "../../site.ts" {
  interface SiteContent {
    /** CA OS only. */
    services: SiteService[];
  }
  interface LeadKinds {
    become_client: true;
    notice: true;
    remind: true;
  }
  interface SiteCards {
    compliance: ComplianceCard;
    gstin: GstinCard;
    notice: NoticeCard;
    bill: BillCard;
    services: ServicesCard;
    needed: NeededCard;
  }
  interface AskContext {
    // CA OS
    profile?: Partial<CaProfile>;
    /** The profile question asked last: entity, gst, turnover or tds. */
    asked?: string;
  }
  interface SiteBlocks {
    ca: SiteCa;
  }
  interface MePages {
    ca: MeCa;
  }
}

/** CA OS: a service the firm offers, with the fee it starts from. */
export interface SiteService {
  name: string;
  about: string;
  /** Paise, or null when the fee is quoted after a call. */
  from_fee: number | null;
  /** "a month", "a return", "a year"... */
  unit: string;
}

export interface DueDate {
  form: string;
  period: string;
  due: string;
  /** "Fri 11 Dec 2026". */
  due_label: string;
  service: string;
  service_label: string;
  days_left: number;
  /** "In 3 days", "Today", "Tomorrow". */
  days_label: string;
  /** Who it's for, on the generic calendar: "Monthly GST filers". Empty for a personal one. */
  who: string;
  /** On a client's own calendar: where it's got to ("Filed", "Waiting on you"). */
  status_label?: string;
}

export interface CaProfile {
  entity: string | null;
  /** Yearly turnover in paise; 0 for salary only. */
  turnover: number | null;
  gst: "monthly" | "qrmp" | "yes" | "none" | null;
  tds: boolean | null;
  /** Whether their accounts have a tax audit, when the turnover leaves it open. */
  audit?: "yes" | "no" | "unsure" | null;
}

export interface ComplianceCard {
  type: "compliance";
  title: string;
  /** The visitor's profile, or null on the generic calendar. `tax_audit`: whether the dates assume a tax audit. */
  profile: (CaProfile & { entity_label: string; turnover_label: string; gst_label: string; tds_label: string; tax_audit: boolean }) | null;
  items: DueDate[];
  notes: string[];
  actions: SiteAction[];
}

export interface GstinCard {
  type: "gstin";
  gstin: string;
  valid: boolean;
  problem: string;
  state_code: string;
  state: string;
  pan: string;
  /** Who holds the PAN: "Firm or LLP", "Company"... */
  holder: string;
  note: string;
}

export interface NoticeCard {
  type: "notice";
  authority: string;
  form: string;
  /** What this kind of notice is, in plain words. */
  about: string;
  period: string;
  demand: Money | null;
  reply_by: string | null;
  reply_by_label: string;
  days_left: number | null;
  days_label: string;
  summary: string;
  note: string;
  actions: SiteAction[];
}

export interface BillCard {
  type: "bill";
  /** False when nothing could be read (a photo with AI off). */
  read: boolean;
  /** "model" or "rules". */
  read_by: string;
  kind: string;
  kind_label: string;
  party: string;
  gstin: string;
  gstin_valid: boolean | null;
  number: string;
  date: string;
  date_label: string;
  taxable: Money | null;
  cgst: Money | null;
  sgst: Money | null;
  igst: Money | null;
  total: Money | null;
  /** Whether the taxable value plus the taxes come to the total. */
  adds_up: boolean | null;
  notes: string[];
  actions: SiteAction[];
}

export interface ServicesCard {
  type: "services";
  items: (SiteService & { from_label: string })[];
  note: string;
  actions: SiteAction[];
}

export interface NeededCard {
  type: "needed";
  months: { period: string; label: string; missing: string[]; received: number }[];
  portal: string | null;
  actions: SiteAction[];
}

// ---------- GET /api/public/site: the "ca" block ----------

export interface SiteCa {
  services: (SiteService & { from_label: string })[];
  team: { name: string; role: string }[];
  /** The standard due dates this month and next, for anyone (no client data). */
  dates: DueDate[];
}

// ---------- GET /api/public/me/:token: a client's page ----------

export interface MeCa {
  product: "ca";
  first_name: string;
  client: string;
  portal: string | null;
  needed: NeededCard["months"];
  due: DueDate[];
  invoices: InvoiceItem[];
  balance: Money;
}
