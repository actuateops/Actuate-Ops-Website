// Jewellery OS's website types: today's rates, prices at today's rate, the
// catalogue, design briefs and consultations, old gold estimates, ring
// sizes, care tips and the rules on large bills; the site's live data; the
// design approval page; and a customer's own page with their orders (and
// the stage tracker), repairs, savings plans and bills.
//
// Weights are milligrams and money paise, each with a label beside it.
// Nothing here ever carries a cost price or a craftsman's rate.

import type { HoursDay, InvoiceItem, Money, SiteAction } from "../../site.ts";

declare module "../../site.ts" {
  interface SiteContent {
    /** Jewellery OS: care tips the site shows and the assistant answers from. */
    jewellery_care?: JewelleryCareTip[];
    /** Jewellery OS: a line under the ring size guide ("We measure it free in the studio"). */
    ring_note?: string;
  }
  interface LeadKinds {
    callback: true;
    old_gold_test: true;
  }
  interface SiteActionKinds {
    /** A consultation time: POST /api/public/site/jewellery/consultation with these and the visitor's name and phone. */
    design_consult: { kind: "design_consult"; label: string; start: string; mode: "studio" | "video"; topic: string };
    /** The brief form (a photo or a few words, then name and phone): POST /api/public/site/jewellery/brief. */
    design_brief: { kind: "design_brief"; label: string; brief: string; facts: BriefFacts };
    /** The design approval page's buttons: POST /api/public/jewellery/approval/:token. */
    design_approve: { kind: "design_approve"; label: string; token: string; version: number; decision: "approve" | "changes" };
  }
  interface SiteCards {
    metal_rates: RatesCard;
    gold_price: PriceItCard;
    catalogue: CatalogueCard;
    design_brief: BriefCard;
    design_consult: ConsultCard;
    consult_booked: ConsultBookedCard;
    old_gold: OldGoldCard;
    ring_size: RingSizeCard;
    jewellery_care: CareCard;
    bill_rules: BillRulesCard;
    hallmark: HallmarkCard;
    custom_order: CustomOrderCard;
    design_note: DesignNoteCard;
    jewellery_repairs: RepairsCard;
    savings_plan: SavingsPlanCard;
  }
  interface SiteBlocks {
    jewellery: SiteJewellery;
  }
  interface MePages {
    jewellery: MeJewellery;
  }
}

export interface JewelleryCareTip {
  title: string;
  text: string;
}

// ---------- Cards ----------

export interface RateItem {
  /** k24, k22, k18, k14, silver, platinum. */
  purity: string;
  /** "22K gold". */
  label: string;
  /** "91.6% pure". */
  about: string;
  per_gram: Money;
  /** Since the rates before, paise a gram (null when there were none). */
  change: number | null;
  /** "₹40 up", "₹25 down", "Same as yesterday", "". */
  change_label: string;
}

export interface RatesCard {
  type: "metal_rates";
  /** The day the rates are for: today's once they're set, else the last ones. */
  date: string;
  date_label: string;
  today: boolean;
  items: RateItem[];
  /** "Set by the studio this morning, a gram" or why they're older. */
  note: string;
  /** When the studio entered them, in the install's time: "Set at 10:40 am on Tue 1 Dec" ("" when unknown). */
  set_label?: string;
}

export interface PriceLineView {
  /** metal, wastage, making, stones, hallmark. */
  key: string;
  label: string;
  basis: string;
  amount: Money;
}

export interface GstView {
  /** "GST 3% on ₹1,29,580". */
  label: string;
  amount: Money;
}

/** A price at today's rate (or an order's locked rate): the calculator's breakdown. */
export interface PriceItCard {
  type: "gold_price";
  title: string;
  purity: string;
  purity_label: string;
  /** Milligrams. */
  weight: number;
  /** "10 g". */
  weight_label: string;
  making_label: string;
  rate: Money;
  /** "22K at ₹11,780 a gram, today's rate". */
  rate_label: string;
  locked: boolean;
  lines: PriceLineView[];
  gst: GstView[];
  /** To the paisa. */
  total: Money;
  /** To the rupee: "About ₹1,33,467". */
  about: Money;
  note: string;
  /** "Making is 8 to 12% for plain gold." */
  making_note: string;
  /** Above ₹2 lakh: the PAN and cash rules; else null. */
  rule_note: string | null;
  actions: SiteAction[];
}

/** A catalogue piece as the public sees it: a price at today's rate, never a cost. */
export interface PieceItem {
  id: string;
  tag: string;
  name: string;
  category: string;
  category_label: string;
  purity: string;
  purity_label: string;
  /** Net metal weight, milligrams. */
  weight: number;
  weight_label: string;
  /** "one diamond", "five diamonds". */
  stones_label: string;
  /** "18K, 1.8 g, one diamond". */
  detail: string;
  price: Money;
  /** "about ₹35,800". */
  price_label: string;
  photo_url: string | null;
  occasions: string[];
  /** in_stock or reserved (sold pieces aren't shown). */
  status: string;
}

export interface CatalogueQuery {
  text: string;
  category: string | null;
  purity: string | null;
  min: number | null;
  max: number | null;
  stones: string[];
  occasion: string | null;
  light: boolean;
}

export interface CatalogueCard {
  type: "catalogue";
  title: string;
  query: CatalogueQuery;
  /** How many pieces fit. */
  count: number;
  items: PieceItem[];
  /** Fits not shown. */
  more: number;
  note: string;
  actions: SiteAction[];
}

export interface BriefFacts {
  category: string | null;
  purity: string | null;
  /** Milligrams. */
  weight_min: number | null;
  weight_max: number | null;
  stones: string[];
  styles: string[];
  /** Paise. */
  budget: number | null;
  occasion: string | null;
  needed_by: string | null;
}

export interface BriefCard {
  type: "design_brief";
  /** "draft": read from their words or photo, to send; "sent": a designer has it. */
  state: "draft" | "sent";
  /** "A lighter temple-style choker in 22K, with small rubies. About 35 g, making 18 to 22%." */
  brief: string;
  facts: BriefFacts;
  /** What a designer still needs: "metal", "budget", "date". */
  missing: string[];
  /** "words" (the rules), or "photo" (AI read a photo). */
  from: "words" | "photo";
  /** A rough range at today's rate, when the brief has a metal and weight. */
  estimate: { low: Money; high: Money; label: string } | null;
  /** For the photo upload. */
  photo: { accept: string[]; max_bytes: number };
  text: string;
  actions: SiteAction[];
}

export interface ConsultSlot {
  start: string;
  end: string;
  date: string;
  /** "Sun 29 Nov at 12:30 pm". */
  label: string;
  day_label: string;
  time_label: string;
  mode: "studio" | "video";
  mode_label: string;
  host: string;
}

export interface ConsultCard {
  type: "design_consult";
  title: string;
  host: string;
  modes: { value: "studio" | "video"; label: string }[];
  /** The way they asked for, if they said. */
  mode: "studio" | "video" | null;
  slots: ConsultSlot[];
  minutes: number;
  note: string;
  actions: SiteAction[];
}

export interface ConsultBookedCard {
  type: "consult_booked";
  start: string;
  end: string;
  /** "Sun 29 Nov at 12:30 pm". */
  when: string;
  mode: "studio" | "video";
  mode_label: string;
  host: string;
  address: string;
  maps: string;
  calendar: { title: string; start: string; end: string; location: string };
  text: string;
}

export interface PerGram {
  purity: string;
  label: string;
  amount: Money;
}

export interface OldGoldCard {
  type: "old_gold";
  /** Milligrams, when they gave a weight. */
  weight: number | null;
  weight_label: string;
  purity: string;
  purity_label: string;
  rate: Money;
  /** At today's rate, before the melting deduction. */
  value: Money | null;
  deduction_pct: number;
  deduction: Money | null;
  /** What it would be worth towards a new piece. */
  estimate: Money | null;
  /** After the deduction, a gram, for each gold purity. */
  per_gram: PerGram[];
  steps: string[];
  note: string;
  actions: SiteAction[];
}

export interface RingSizeRow {
  /** Indian size. */
  size: number;
  /** Inside diameter, mm. */
  diameter: number;
  /** Inside circumference, mm. */
  circumference: number;
}

export interface RingSizeCard {
  type: "ring_size";
  ways: string[];
  /** The size for what they measured, if they gave a number. */
  match: (RingSizeRow & { label: string }) | null;
  chart: RingSizeRow[];
  note: string;
}

export interface CareCard {
  type: "jewellery_care";
  items: JewelleryCareTip[];
}

export interface BillRulesCard {
  type: "bill_rules";
  items: { title: string; text: string }[];
}

export interface HallmarkCard {
  type: "hallmark";
  text: string;
  steps: string[];
}

// ---------- A customer's own records ----------

export interface StageStep {
  key: string;
  /** "Your approval" on the customer's page. */
  label: string;
  state: "done" | "now" | "next";
  /** When it was done, or when it's planned. */
  date: string | null;
  /** "Sat 14 Nov", "Waiting for you", "". */
  date_label: string;
}

export interface DesignView {
  version: number;
  note: string;
  by: string;
  date: string;
  date_label: string;
  parts: { label: string; weight: number; weight_label: string }[];
  files: { id: string; name: string; type: string; url: string }[];
  /** waiting, approved, changes. */
  approval: string;
  approval_label: string;
  /** "Approved by Sneha Reddy on Sat 28 Nov". */
  approved_label: string;
  change_note: string;
  /** The approval page, and its token for POST /api/public/jewellery/approval/:token. */
  link: string | null;
  token: string | null;
  /** While it waits: "Approve the design" (design_approve) and "Ask for changes" (ask). */
  actions: SiteAction[];
}

export interface OrderMoney {
  estimate: Money;
  lines: PriceLineView[];
  gst: GstView[];
  rate: { purity_label: string; per_gram: Money; locked: boolean; date: string; date_label: string; text: string };
  advance: { asked: Money; paid: Money; date_label: string; mode_label: string };
  balance: Money;
  /** How the final bill is worked out. */
  note: string;
  /** The PAN and cash rules, when the order is above ₹2 lakh. */
  rules_note: string;
}

export interface TeamMember {
  name: string;
  title: string;
  initials: string;
  about: string;
}

export interface OrderView {
  id: string;
  number: string;
  title: string;
  kind: string;
  kind_label: string;
  /** "A polki necklace and jhumkas in 22K, about 72 g. Usually 3 to 5 weeks from the brief." */
  about: string;
  purity: string;
  purity_label: string;
  weight_label: string;
  due: string;
  due_label: string;
  status: string;
  status_label: string;
  stage: string;
  stage_label: string;
  /** Brief to ready (and delivered once it is). */
  stages: StageStep[];
  done: number;
  total: number;
  /** "After you approve, Arvind Chary starts the casting on Tue 1 Dec." */
  next_step: string;
  design: DesignView | null;
  money: OrderMoney;
  team: TeamMember[];
}

export interface CustomOrderCard {
  type: "custom_order";
  order: OrderView;
}

/** "Can it be lighter?" on an order: what a gram less saves, and buttons to pass the note to the designer or keep the design. */
export interface DesignNoteCard {
  type: "design_note";
  /** The trade-off, in plain words. */
  note: string;
  /** "Your locked 22K rate" or "Today's 22K rate". */
  rate_label: string;
  /** A gram less, with its making and GST. */
  per_gram: Money;
  /** "The pair 4 g lighter". */
  example: { label: string; amount: Money } | null;
  actions: SiteAction[];
}

export interface RepairView {
  id: string;
  number: string;
  item: string;
  work: string[];
  work_label: string;
  received_label: string;
  ready_by: string;
  ready_by_label: string;
  status: string;
  status_label: string;
  quote: Money | null;
  weight_in_label: string;
  weight_out_label: string;
}

export interface RepairsCard {
  type: "jewellery_repairs";
  items: RepairView[];
}

export interface PlanView {
  id: string;
  number: string;
  scheme: string;
  monthly: Money;
  months: number;
  paid_count: number;
  paid: Money;
  bonus: Money;
  /** Paid plus the bonus, once every instalment is in. */
  worth: Money;
  maturity: string;
  maturity_label: string;
  next: { n: number; due: string; due_label: string; amount: Money } | null;
  status: string;
  status_label: string;
  instalments: { n: number; due: string; due_label: string; paid: boolean; paid_label: string }[];
}

export interface SavingsPlanCard {
  type: "savings_plan";
  plans: PlanView[];
  note: string;
}

// ---------- GET /api/public/site: the "jewellery" block ----------

export interface SiteJewellery {
  rates: RatesCard;
  /** Pieces the studio highlights, priced at today's rate. */
  highlights: PieceItem[];
  categories: { value: string; label: string; count: number; from: Money | null }[];
  making: { style: string; label: string; low: number; high: number; text: string }[];
  /** `check`: how to check a HUID yourself (the BIS CARE app). */
  hallmark: { charge: Money; text: string; check?: string };
  old_gold: { deduction_pct: number; per_gram: PerGram[]; text: string };
  gst: { jewellery: number; job_work: number };
  rules: { pan_limit: Money; cash_limit: Money; text: string };
  hours: { open_now: boolean; label: string; days: HoursDay[]; text: string };
  consult: { modes: { value: "studio" | "video"; label: string }[]; minutes: number; days: HoursDay[]; text: string; next: ConsultSlot[] };
  team: TeamMember[];
  durations: { orders: string; repairs: string; advance_pct: number };
  ring_sizes: RingSizeRow[];
  ring_note: string;
  care: JewelleryCareTip[];
}

// ---------- GET /api/public/me/:token: a customer's own page ----------

export interface MeJewellery {
  product: "jewellery";
  first_name: string;
  /** Their saved ring size, or "". */
  ring_size: string;
  pan_on_file: boolean;
  orders: OrderView[];
  repairs: RepairView[];
  plans: PlanView[];
  invoices: InvoiceItem[];
  balance: Money;
}

// ---------- Requests ----------

/** POST /api/public/site/jewellery/price. */
export interface PriceRequest {
  purity: string;
  /** Grams as typed: 10 or "10.25". */
  grams: string | number;
  making_pct?: number;
  category?: string;
}

/** POST /api/public/site/jewellery/oldgold. */
export interface OldGoldRequest {
  grams: string | number;
  purity: string;
}

/** POST /api/public/site/jewellery/catalogue. */
export interface CatalogueRequest {
  text?: string;
  category?: string;
  purity?: string;
  /** Paise. */
  max?: number;
  occasion?: string;
}

/** POST /api/public/site/jewellery/consultation. */
export interface ConsultRequest {
  name: string;
  phone: string;
  start: string;
  mode: "studio" | "video";
  topic?: string;
  brief?: string;
  website?: string;
}

/** POST /api/public/jewellery/approval/:token. */
export interface ApprovalRequest {
  decision: "approve" | "changes";
  version: number;
  /** Their name, to approve. */
  name?: string;
  /** What to change. */
  note?: string;
}
