// The client's public website and customer area: what the Worker sends and
// the app renders. Everything here is data, never HTML. Each card carries
// the labels people read (dates, times and money already formatted, as the
// app formats them elsewhere) beside the raw values (YYYY-MM-DD dates in the
// install's time zone, money in whole paise).

import type { Brand } from "./api.ts";
import type { ProductId } from "./products.ts";

// ---------- The "site" setting: what the owner edits ----------

export interface SiteFaq {
  q: string;
  a: string;
}

export interface SiteSocials {
  instagram: string;
  facebook: string;
  youtube: string;
  /** A Google Maps (or similar) link to the business. */
  maps: string;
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

/** CA OS: a service the firm offers, with the fee it starts from. */
export interface SiteService {
  name: string;
  about: string;
  /** Paise, or null when the fee is quoted after a call. */
  from_fee: number | null;
  /** "a month", "a return", "a year"... */
  unit: string;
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

export interface SiteContent {
  enabled: boolean;
  theme: "colour" | "mono";
  /** The site's own address without https://, e.g. smileline.in. Empty until it has one. */
  host: string;
  headline: string;
  intro: string;
  about: string;
  highlights: string[];
  faqs: SiteFaq[];
  /** File ids of photos. */
  photos: string[];
  socials: SiteSocials;
  review_link: string;
  seo_description: string;
  /** Dental OS only. */
  aftercare: SiteAftercare[];
  explain: SiteExplain[];
  /** CA OS only. */
  services: SiteService[];
  /** Event OS only. */
  portfolio: SitePortfolioItem[];
  themes: SiteTheme[];
  cities: string[];
}

export const SITE_LIMITS = {
  highlights: 6,
  faqs: 20,
  photos: 12,
  aftercare: 12,
  explain: 12,
  services: 16,
  portfolio: 24,
  themes: 12,
  cities: 12,
  /** The assistant reads at most this much of a message. */
  message: 4000,
  /** Photos for the dentist. */
  photoBytes: 8 * 1024 * 1024,
  /** Photos of bills (CA OS), read only when AI is on. */
  billBytes: 4 * 1024 * 1024,
} as const;

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

// ---------- What cards let people do ----------

export type LeadKind = "become_client" | "notice" | "remind" | "callback";
export const LEAD_KINDS: Record<ProductId, LeadKind[]> = { dental: ["callback"], ca: ["become_client", "notice", "remind"], events: [] };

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

/**
 * Something a card lets the visitor do. The app decides how it looks; the
 * comment on each says which endpoint it ends up at.
 */
export type SiteAction =
  /** tel: link. */
  | { kind: "call"; label: string; href: string }
  /** wa.me link with a message filled in. */
  | { kind: "whatsapp"; label: string; href: string }
  /** POST /api/public/booking with these values plus the visitor's name and phone. */
  | { kind: "book"; label: string; treatment_id: string; start: string; provider_id: string }
  /** Sends `message` to the assistant as if typed. */
  | { kind: "ask"; label: string; message: string }
  /** A short form (name, phone, email), then POST /api/public/site/lead. */
  | { kind: "lead"; label: string; lead: LeadKind; message: string; details: Record<string, string | number | boolean | null> }
  /** The enquiry form, filled in, then POST /api/public/enquiry. */
  | { kind: "enquiry"; label: string; facts: EnquiryPrefill }
  /** The photo upload, then POST /api/public/site/photo. */
  | { kind: "photo"; label: string }
  /** POST /api/public/site/estimate with these treatments. */
  | { kind: "estimate"; label: string; treatment_ids: string[] }
  /** A page: an invoice, prescription, proposal, upload page or map. */
  | { kind: "link"; label: string; href: string }
  /** "Get my page": POST /api/public/me/link. */
  | { kind: "me"; label: string }
  /** Customer area: POST /api/public/me/:token/appointments/:id/cancel. */
  | { kind: "cancel"; label: string; appointment_id: string };

// ---------- Pieces cards share ----------

export interface Money {
  amount: number;
  label: string;
}

export interface Contact {
  phone: string;
  phone_label: string;
  /** tel: link, or "" without a phone number. */
  call: string;
  /** wa.me link, or "". */
  whatsapp: string;
  email: string;
  address: string;
  /** A maps link: the one in the site's socials, else a search for the address. */
  maps: string;
}

/** A free appointment time (Dental OS). */
export interface SlotOption {
  start: string;
  end: string;
  date: string;
  time: string;
  /** "Today at 5:30 pm", "Tomorrow at 11 am", "Mon 30 Nov at 6 pm". */
  label: string;
  /** "Today", "Tomorrow", "Mon 30 Nov". */
  day_label: string;
  /** "5:30 pm". */
  time_label: string;
  provider_id: string;
  dentist: string;
  treatment_id: string;
}

export interface DayCount {
  date: string;
  /** "Mon 30". */
  label: string;
  weekday: string;
  free: number;
  closed: boolean;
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

// ---------- Cards ----------

export interface SlotsCard {
  type: "slots";
  title: string;
  treatment: { id: string; name: string; duration: number; duration_label: string; price: number; price_label: string };
  /** The day asked about, if any. */
  day: string | null;
  day_label: string;
  dentist: { id: string; name: string } | null;
  slots: SlotOption[];
  /** Why the times are on another day, or "" when they're the ones asked for. */
  note: string;
  /** The next days with space, when the day asked for has none. */
  days: DayCount[];
  actions: SiteAction[];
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

export interface HoursDay {
  day: string;
  name: string;
  sessions: { from: string; to: string; label: string }[];
  closed: boolean;
}

export interface HoursCard {
  type: "hours";
  open_now: boolean;
  /** "Open now until 2 pm", "Closed now. Opens Monday at 10 am". */
  label: string;
  days: HoursDay[];
  text: string;
  contact: Contact;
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

export interface HandoffCard {
  type: "handoff";
  title: string;
  text: string;
  contact: Contact;
  actions: SiteAction[];
}

export interface FaqCard {
  type: "faq";
  items: SiteFaq[];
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

export interface LeadCard {
  type: "lead";
  lead: LeadKind | "enquiry";
  /** "ask": the form to fill in; "sent": it reached a person. */
  state: "ask" | "sent";
  title: string;
  text: string;
  actions: SiteAction[];
}

export interface BookedCard {
  type: "booked";
  start: string;
  end: string;
  /** "Fri 4 Dec at 11 am". */
  when: string;
  dentist: string;
  treatment: string;
  address: string;
  maps: string;
  /** For "add to calendar". */
  calendar: { title: string; start: string; end: string; location: string };
  text: string;
}

// The customer area's cards (their own records only).

export interface VisitItem {
  id: string;
  start: string;
  end: string;
  /** "Fri 4 Dec at 11 am". */
  label: string;
  dentist: string;
  treatment: string;
  status: string;
  status_label: string;
  can_cancel: boolean;
}

export interface VisitsCard {
  type: "visits";
  title: string;
  items: VisitItem[];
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

export interface InvoiceItem {
  number: string;
  date: string;
  date_label: string;
  /** What it's for: "Root canal treatment", "Advance on booking (30%)". */
  label: string;
  total: Money;
  paid: Money;
  due: Money;
  due_date: string;
  due_date_label: string;
  status: string;
  status_label: string;
  /** The public invoice page, or null for a payment not invoiced yet. */
  link: string | null;
}

export interface MoneyCard {
  type: "money";
  title: string;
  items: InvoiceItem[];
  balance: Money;
  actions: SiteAction[];
}

export interface PrescriptionsCard {
  type: "prescriptions";
  items: { date: string; date_label: string; dentist: string; medicines: number; link: string | null }[];
  note: string;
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

export interface NeededCard {
  type: "needed";
  months: { period: string; label: string; missing: string[]; received: number }[];
  portal: string | null;
  actions: SiteAction[];
}

export type Card =
  | SlotsCard
  | PriceCard
  | EstimateCard
  | ExplainCard
  | DentistCard
  | HoursCard
  | UrgentCard
  | HandoffCard
  | FaqCard
  | PhotoCard
  | AftercareCard
  | ComplianceCard
  | GstinCard
  | NoticeCard
  | BillCard
  | ServicesCard
  | PlanCard
  | AvailabilityCard
  | BudgetCard
  | IdeasCard
  | PackagesCard
  | PortfolioCard
  | LeadCard
  | BookedCard
  | VisitsCard
  | PlansCard
  | MoneyCard
  | PrescriptionsCard
  | EventCard
  | RsvpCard
  | NeededCard;

export type CardType = Card["type"];

// ---------- Requests and responses ----------

/** The assistant's memory between turns. The app sends back what it was given. */
export interface AskContext {
  /** What the last answer was about. */
  topic?: string;
  lang?: "en" | "hi";
  turns?: number;
  // Dental OS
  treatment_id?: string;
  provider_id?: string;
  day?: string;
  window?: "morning" | "afternoon" | "evening";
  after?: string;
  // CA OS
  profile?: Partial<CaProfile>;
  /** The profile question asked last: entity, gst, turnover or tds. */
  asked?: string;
  // Event OS
  facts?: { event_type?: string | null; date?: string | null; city?: string | null; guests?: number | null; budget?: number | null };
}

export interface AskRequest {
  message: string;
  context?: AskContext;
}

/** What the assistant (and the estimate, budget, ideas, lead and photo endpoints) answer with. */
export interface SiteAnswer {
  reply: string;
  cards: Card[];
  /** Things to tap next; each is a message the assistant understands. */
  suggestions: string[];
}

export interface AskResponse extends SiteAnswer {
  context: AskContext;
  lang: "en" | "hi";
}

export interface EstimateRequest {
  treatment_ids?: string[];
  text?: string;
  /** FDI tooth number, e.g. "36". */
  tooth?: string;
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

export interface LeadRequest {
  name: string;
  phone: string;
  email?: string;
  message: string;
  kind: LeadKind;
  details?: Record<string, string | number | boolean | null>;
  /** Honeypot: people leave it empty. */
  website?: string;
}

export interface MeLinkRequest {
  phone: string;
}

export interface MeLinkResponse {
  ok: true;
  /** The same words whether or not the number is known. */
  message: string;
  /** Demo installs only, when the number is known: the link (the first, when several people share the number), so the demo can open it. */
  link?: string;
  /** Demo installs only: one link for each patient, client or customer on that number. */
  links?: string[];
}

export interface CancelRequest {
  reason?: string;
}

// ---------- GET /api/public/site ----------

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

export interface SiteCa {
  services: (SiteService & { from_label: string })[];
  team: { name: string; role: string }[];
  /** The standard due dates this month and next, for anyone (no client data). */
  dates: DueDate[];
}

export interface SiteEvents {
  packages: PackagesCard["groups"];
  portfolio: PortfolioCard["items"];
  themes: SiteTheme[];
  /** Days with an event booked in the next 12 months: dates only. */
  booked: string[];
  cities: string[];
}

export interface SiteResponse {
  product: ProductId;
  brand: Brand;
  business: { legal_name: string; phone: string; email: string; address: string; city: string; website: string; gstin: string };
  site: SiteContent & { photo_urls: string[] };
  contact: Contact;
  today: string;
  now: string;
  tz: string;
  /** Things to ask first. */
  suggestions: string[];
  dental?: SiteDental;
  ca?: SiteCa;
  events?: SiteEvents;
}

// ---------- GET /api/public/me/:token ----------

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

export interface MeEvents {
  product: "events";
  first_name: string;
  events: (EventSummary & { payments: InvoiceItem[]; paid: Money; due: Money; upcoming: Money })[];
}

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

export type MePage = (MeDental | MeEvents | MeCa) & {
  brand: Brand;
  contact: Contact;
  /** When this link stops working (YYYY-MM-DD). */
  expires: string;
  suggestions: string[];
};
