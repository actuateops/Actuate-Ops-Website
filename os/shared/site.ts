// The client's public website and customer area: what the Worker sends and
// the app renders. Everything here is data, never HTML. Each card carries
// the labels people read (dates, times and money already formatted, as the
// app formats them elsewhere) beside the raw values (YYYY-MM-DD dates in the
// install's time zone, money in whole paise).
//
// This file holds what every product shares. Each product adds its own
// cards, actions, lead kinds, site content, site block and customer page
// from its own file (shared/products/<id>/site.ts, and the clinic core's in
// shared/clinic/site.ts) by adding to the registries below with
// `declare module "../../site.ts" { interface SiteCards { … } }`. Fields a
// product adds to SiteContent or AskContext must be optional.

import type { Brand } from "./api.ts";
import type { ProductId } from "./products/kit.ts";
import { PACKS } from "./products/index.ts";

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

/** The site's content. Products add their own fields (Dental's aftercare notes, CA's services, Event's past events). */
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

/** What the website's lead form can ask a person for. Products add theirs: { callback: true }. */
export interface LeadKinds {}
export type LeadKind = Extract<keyof LeadKinds, string>;
export const LEAD_KINDS: Record<ProductId, LeadKind[]> = Object.fromEntries(PACKS.map((p) => [p.def.id, p.leads]));

/**
 * Something a card lets the visitor do, by kind. The app decides how it
 * looks; the comment on each says which endpoint it ends up at. Products
 * add theirs (the clinic core's "book", Event OS's "enquiry").
 */
export interface SiteActionKinds {
  /** tel: link. */
  call: { kind: "call"; label: string; href: string };
  /** wa.me link with a message filled in. */
  whatsapp: { kind: "whatsapp"; label: string; href: string };
  /** Sends `message` to the assistant as if typed. */
  ask: { kind: "ask"; label: string; message: string };
  /** A short form (name, phone, email), then POST /api/public/site/lead. */
  lead: { kind: "lead"; label: string; lead: LeadKind; message: string; details: Record<string, string | number | boolean | null> };
  /** A page: an invoice, prescription, proposal, upload page or map. */
  link: { kind: "link"; label: string; href: string };
  /** "Get my page": POST /api/public/me/link. */
  me: { kind: "me"; label: string };
}
export type SiteAction = SiteActionKinds[keyof SiteActionKinds];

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

// ---------- Cards ----------

/** Every card, by its type. Products add theirs: { slots: SlotsCard }. */
export interface SiteCards {
  handoff: HandoffCard;
  faq: FaqCard;
  lead: LeadCard;
  money: MoneyCard;
}
export type Card = SiteCards[keyof SiteCards];
export type CardType = Card["type"];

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

export interface LeadCard {
  type: "lead";
  /** A lead kind, or "enquiry" for Event OS's enquiry form. */
  lead: LeadKind | "enquiry";
  /** "ask": the form to fill in; "sent": it reached a person. */
  state: "ask" | "sent";
  title: string;
  text: string;
  actions: SiteAction[];
}

// The customer area's cards (their own records only).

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

// ---------- Requests and responses ----------

/** The assistant's memory between turns. The app sends back what it was given. Products add their own (optional) fields. */
export interface AskContext {
  /** What the last answer was about. */
  topic?: string;
  lang?: "en" | "hi";
  turns?: number;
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

// ---------- GET /api/public/site ----------

/** Each product's live data on its site, under its own id: { dental: SiteDental }. */
export interface SiteBlocks {}

export interface SiteResponse extends Partial<SiteBlocks> {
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
}

// ---------- GET /api/public/me/:token ----------

/** Each product's customer page, under its own id: { dental: MeDental }. Each has `product` set to that id. */
export interface MePages {}

export type MePage = MePages[keyof MePages] & {
  brand: Brand;
  contact: Contact;
  /** When this link stops working (YYYY-MM-DD). */
  expires: string;
  suggestions: string[];
};

// Each product's own types, still importable from here.
export type * from "./clinic/site.ts";
export type * from "./products/dental/site.ts";
export type * from "./products/ca/site.ts";
export type * from "./products/events/site.ts";
