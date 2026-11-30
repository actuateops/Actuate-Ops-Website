// Event OS's website types: past work, idea themes, a one-line plan, date
// checks, budgets, the price list, the site's live data and a customer's
// own event page.

import type { InvoiceItem, Money, SiteAction } from "../../site.ts";

declare module "../../site.ts" {
  interface SiteContent {
    /** Event OS only. */
    portfolio: SitePortfolioItem[];
    themes: SiteTheme[];
    cities: string[];
  }
  interface SiteActionKinds {
    /** The enquiry form, filled in, then POST /api/public/enquiry. */
    enquiry: { kind: "enquiry"; label: string; facts: EnquiryPrefill };
  }
  interface SiteCards {
    plan: PlanCard;
    availability: AvailabilityCard;
    budget: BudgetCard;
    ideas: IdeasCard;
    packages: PackagesCard;
    portfolio: PortfolioCard;
    event: EventCard;
    rsvp: RsvpCard;
  }
  interface AskContext {
    // Event OS
    facts?: { event_type?: string | null; date?: string | null; city?: string | null; guests?: number | null; budget?: number | null };
  }
  interface SiteBlocks {
    events: SiteEvents;
  }
  interface MePages {
    events: MeEvents;
  }
}

/** Event OS: past work the owner chose to show. Never pulled from customer records. */
export interface SitePortfolioItem {
  title: string;
  /** An event type value: wedding, engagement, corporate... */
  type: string;
  city: string;
  /** YYYY-MM */
  month: string;
  guests: number | null;
  about: string;
  /** File id of a photo, if there is one. */
  photo: string | null;
}

/** Event OS: a look the company offers, for "ideas" answers. */
export interface SiteTheme {
  name: string;
  /** Two to six colours like #be185d. */
  palette: string[];
  lines: string[];
}

export type Decor = "simple" | "classic" | "premium";

/** What a planner needs to start a proposal (Event OS). */
export interface EnquiryPrefill {
  event_type: string | null;
  date: string | null;
  city: string | null;
  guests: number | null;
  /** Paise. */
  budget: number | null;
  functions: string[];
  message: string;
}

export interface BudgetLine {
  category: string;
  label: string;
  low: number;
  high: number;
  low_label: string;
  high_label: string;
  /** How it's worked out: "₹1,800 a plate × 300 guests × 3 dinners". */
  basis: string;
}

export interface PlanCard {
  type: "plan";
  title: string;
  event_type: string | null;
  event_label: string;
  date: string | null;
  date_label: string;
  city: string | null;
  guests: number | null;
  budget: Money | null;
  functions: { name: string; about: string }[];
  /** The budget (or the typical cost) split by category. */
  split: { category: string; label: string; amount: number; amount_label: string; share: number }[];
  estimate: { low: number; high: number; label: string };
  budget_note: string;
  availability: { date: string; free: boolean; label: string } | null;
  /** What's still needed for a fuller plan: "date", "guests"... */
  missing: string[];
  actions: SiteAction[];
}

export interface AvailabilityCard {
  type: "availability";
  date: string;
  date_label: string;
  free: boolean;
  label: string;
  /** Free days near it. */
  nearby: { date: string; label: string }[];
  actions: SiteAction[];
}

export interface BudgetCard {
  type: "budget";
  guests: number;
  decor: Decor;
  functions: string[];
  lines: BudgetLine[];
  low: number;
  high: number;
  range_label: string;
  per_guest_label: string;
  note: string;
  actions: SiteAction[];
}

export interface IdeasCard {
  type: "ideas";
  name: string;
  palette: string[];
  lines: string[];
  /** Other themes to ask about. */
  others: string[];
  /** True when nothing matched and this is a favourite instead. */
  fallback: boolean;
  actions: SiteAction[];
}

export interface PackagesCard {
  type: "packages";
  groups: { section: string; label: string; items: { name: string; unit: string; price: number; price_label: string }[] }[];
  note: string;
  actions: SiteAction[];
}

export interface PortfolioCard {
  type: "portfolio";
  items: (SitePortfolioItem & { type_label: string; month_label: string; photo_url: string | null })[];
  actions: SiteAction[];
}

export interface EventFunction {
  name: string;
  date: string;
  date_label: string;
  start: string;
  end: string;
  time_label: string;
  venue: string;
}

export interface EventSummary {
  id: string;
  name: string;
  type: string;
  type_label: string;
  start: string;
  end: string;
  dates_label: string;
  city: string;
  venue: string;
  status: string;
  status_label: string;
  functions: EventFunction[];
  rsvp: { invited: number; yes: number; maybe: number; no: number; waiting: number };
  proposal: { number: string; status: string; status_label: string; link: string | null } | null;
}

export interface EventCard {
  type: "event";
  event: EventSummary;
}

export interface RsvpCard {
  type: "rsvp";
  event: string;
  counts: EventSummary["rsvp"];
  text: string;
}

export interface BudgetRequest {
  guests: number;
  /** Paise a plate. */
  per_plate?: number;
  decor?: Decor;
  functions?: string[];
}

export interface IdeasRequest {
  theme: string;
}

// ---------- GET /api/public/site: the "events" block ----------

export interface SiteEvents {
  packages: PackagesCard["groups"];
  portfolio: PortfolioCard["items"];
  themes: SiteTheme[];
  /** Days with an event booked in the next 12 months: dates only. */
  booked: string[];
  cities: string[];
}

// ---------- GET /api/public/me/:token: a customer's event page ----------

export interface MeEvents {
  product: "events";
  first_name: string;
  events: (EventSummary & { payments: InvoiceItem[]; paid: Money; due: Money; upcoming: Money })[];
}
