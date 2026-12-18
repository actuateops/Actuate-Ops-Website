// Jewellery OS's online shop (module "shop"): the contract between the
// server (worker/products/jewellery/erp/shop/) and the app and website.
// Every request and response of the shop's routes is typed here, with the
// shop's settings and the small pure helpers both sides use: status words,
// which actions an order or a return can take next, price bands, PIN code
// checks, the delivery charge and the cart's totals for display.
//
// Units as everywhere in Jewellery OS: weights in whole milligrams, money in
// whole paise (Money carries the amount and its label), dates YYYY-MM-DD,
// local times YYYY-MM-DDTHH:MM in the install's time zone.
//
// Routes (paths as the browser calls them):
//
// Website, under /api/public/site (rate limited, 404 while the website is off):
//   GET  /jewellery/shop                              → ShopInfo
//   GET  /jewellery/shop/pieces?…                     → ShopPieceList   (query: ShopPieceQuery)
//   GET  /jewellery/shop/pieces/:id                   → ShopPieceDetail
//   POST /jewellery/shop/quote                        ShopQuoteRequest → ShopQuote
//   POST /jewellery/shop/checkout                     ShopCheckoutRequest → ShopCheckoutResponse
//                                                     (409 ShopCheckoutProblem when the price changed or a piece went)
//   GET  /jewellery/shop/orders/:token                → ShopOrderStatus
//   POST /jewellery/shop/orders/:token/pay            → ShopPayAgainResponse (start the payment again while the hold lasts)
//   POST /jewellery/shop/orders/:token/razorpay       ShopRazorpayVerifyRequest → ShopOrderStatus
//   POST /jewellery/shop/orders/:token/test-pay       ShopTestPayRequest → ShopOrderStatus (only with no Razorpay keys)
//   With the module switched off, GET /jewellery/shop answers { on: false } and every other route is a 404.
//
// Payment gateway, under /api/public:
//   POST /jewellery/shop/razorpay/webhook             Razorpay's event, signed with X-Razorpay-Signature → { ok: true }
//
// Customer's own page, under /api/public/me (the page's token):
//   GET  /:token/jewellery/shop/orders                → ShopMeOrders
//   POST /:token/jewellery/shop/returns               ShopReturnRequest (JSON, or multipart with up to 3 "photo" files) → ShopReturnResponse
//
// Back office, under /api/jewellery/shop (need "shop": "view" to read, "edit" for actions):
//   GET  /setup                                       → ShopSetup (the gateway's state, the webhook address, pieces on the shop)
//   GET  /orders?status=&q=&delivery=                 → ShopOrderList
//   GET  /orders/:id                                  → ShopOrderDetail
//   GET  /orders/:id/link                             → ShopOrderLink (the buyer's signed order page, to send them)
//   POST /orders/:id/pack                             {}                     → ShopActionResult
//   POST /orders/:id/ship                             ShopShipRequest        → ShopActionResult
//   POST /orders/:id/ready                            ShopReadyRequest       → ShopActionResult
//   POST /orders/:id/delivered                        {}                     → ShopActionResult
//   POST /orders/:id/collected                        {}                     → ShopActionResult
//   POST /orders/:id/cancel                           ShopCancelRequest      → ShopActionResult
//   POST /orders/:id/refund                           ShopRefundRequest      → ShopActionResult
//   GET  /returns?status=                             → ShopReturnList
//   GET  /returns/:id                                 → ShopReturnDetail
//   POST /returns/:id/approve                         ShopReturnNoteRequest  → ShopReturnActionResult
//   POST /returns/:id/decline                         ShopReturnNoteRequest  → ShopReturnActionResult
//   POST /returns/:id/received                        {}                     → ShopReturnActionResult
//   POST /returns/:id/refund                          ShopReturnRefundRequest → ShopReturnActionResult
//   POST /returns/:id/exchange                        ShopReturnNoteRequest  → ShopReturnActionResult
//
// Settings: GET /api/admin/settings returns `jewellery_shop` (ShopSettings);
// PUT /api/admin/settings/jewellery_shop saves it (checked, 400 with the reason).

import { money } from "../../format.ts";
import { optionLabel, type Option } from "../../schema.ts";
import type { Money } from "../../site.ts";
import type { PriceItCard } from "./site.ts";
import { DELIVERY_KINDS, PAYMENT_STATES, RETURN_KINDS, RETURN_REASONS, RETURN_STATUSES, SHOP_ORDER_STATUSES } from "./erp.ts";

export type ShopOrderStatusKey = "pending_payment" | "paid" | "packed" | "shipped" | "ready_pickup" | "delivered" | "collected" | "cancelled" | "refunded";
export type ShopReturnStatusKey = "requested" | "approved" | "received" | "refunded" | "exchanged" | "rejected";
export type DeliveryKind = "ship" | "pickup";
export type ShopGateway = "razorpay" | "test";
export type ShopPaymentState = "created" | "paid" | "failed" | "refunded";

// ---------- Settings ----------

export interface ShopGrievance {
  name: string;
  email: string;
  phone: string;
}

/** Settings → Online shop (key "jewellery_shop"). */
export interface ShopSettings {
  /** Take orders and payments on the website. Off: the pieces still show, with "Call or visit to buy". */
  selling: boolean;
  /** Paise, before GST. 0 is free delivery. */
  delivery_charge: number;
  /** Delivery is free on orders of this much or more (paise, the pieces' total with GST); null: no threshold. */
  free_delivery_above: number | null;
  /** The line about insured delivery shown on every piece and at checkout. */
  insured_note: string;
  /** Delivers anywhere in India, or only to PIN codes starting with one of `delivery_pins`. */
  delivery_area: "india" | "pins";
  /** PIN code prefixes, 1 to 6 digits each: "500", "5000". */
  delivery_pins: string[];
  /** Customers may collect from the store (or a store marked for collection, with the stores module). */
  pickup: boolean;
  /** Minutes the pieces are held for a buyer while they pay (5 to 60). */
  hold_minutes: number;
  /** Days after delivery or collection to ask for a return; 0: no returns. */
  return_days: number;
  /** Days after delivery or collection to ask for an exchange; 0: no exchanges. */
  exchange_days: number;
  return_policy: string;
  shipping_policy: string;
  /** The grievance officer customers can write to (shown at checkout and on every order). */
  grievance: ShopGrievance;
}

// ---------- Small shared shapes ----------

export interface ShopOption {
  value: string;
  label: string;
  count: number;
}

export interface ShopStore {
  /** A store's id with the stores module, else "studio" (the studio's own address). */
  id: string;
  name: string;
  address: string;
  phone: string;
  hours: string;
}

export interface ShopSeller {
  /** The business's legal name, else the brand. */
  name: string;
  address: string;
  gstin: string;
  phone: string;
  email: string;
}

export interface ShopGrievanceView extends ShopGrievance {
  /** False when the studio hasn't named its grievance officer: the business's own email and phone are shown. */
  named: boolean;
  text: string;
}

export interface ShopPolicyLines {
  /** "Free insured delivery across India." */
  delivery: string;
  /** "Returns within 7 days of delivery, exchanges within 15 days." or "No returns on online orders." */
  returns: string;
}

// ---------- Website: the shop ----------

/** GET /api/public/site/jewellery/shop */
export interface ShopInfo {
  /** The module is on for this install. Off: nothing else in here is filled in. */
  on: boolean;
  /** Orders and payments are taken (Settings → Online shop). */
  selling: boolean;
  /** What to tell visitors when `on` or `selling` is false, or today's prices aren't set; "" otherwise. */
  message: string;
  /** Today's rates are set, so pieces have prices and can be bought. */
  priced: boolean;
  /** "Prices at today's rates, set at 10:40 am." */
  rates_note: string;
  count: number;
  categories: ShopOption[];
  purities: ShopOption[];
  occasions: ShopOption[];
  bands: ShopOption[];
  sorts: { value: ShopSort; label: string }[];
  delivery: {
    ship: boolean;
    charge: Money;
    free_above: Money | null;
    text: string;
    insured_note: string;
    /** "Anywhere in India" or "PIN codes starting 500, 501". */
    areas_text: string;
  };
  pickup: { allowed: boolean; stores: ShopStore[]; text: string };
  hold_minutes: number;
  returns: { return_days: number; exchange_days: number; text: string };
  policies: { returns: string; shipping: string };
  seller: ShopSeller;
  grievance: ShopGrievanceView;
  pan: { limit: Money; text: string };
  payment: { gateway: ShopGateway; test: boolean; text: string };
}

export type ShopSort = "featured" | "price_asc" | "price_desc" | "weight_asc" | "new";

/** GET /api/public/site/jewellery/shop/pieces: the query string. All optional. */
export interface ShopPieceQuery {
  category?: string;
  purity?: string;
  occasion?: string;
  /** A PRICE_BANDS key. */
  band?: string;
  /** Plain words: "light diamond pendant under 50000". */
  q?: string;
  sort?: ShopSort;
  /** From 1; 24 a page. */
  page?: number;
}

/** A piece as the shop lists it: priced exactly at today's rate (to the paisa), never a cost. */
export interface ShopPiece {
  id: string;
  tag: string;
  name: string;
  category: string;
  category_label: string;
  purity: string;
  purity_label: string;
  /** Net metal weight, mg. */
  weight: number;
  weight_label: string;
  stones_label: string;
  /** "18K, 1.8 g, one diamond". */
  detail: string;
  occasions: string[];
  photo_url: string | null;
  /** Exact, with GST; null when today's rates aren't set. */
  price: Money | null;
  /** "₹35,812.40", or "Price once today's rates are set". */
  price_label: string;
  featured: boolean;
  /** In stock and not held for another buyer. */
  available: boolean;
}

export interface ShopPieceList {
  items: ShopPiece[];
  count: number;
  page: number;
  pages: number;
  priced: boolean;
  /** What the search understood, or why nothing fits. */
  note: string;
  query: { category: string | null; purity: string | null; occasion: string | null; band: string | null; q: string; sort: ShopSort; min: number | null; max: number | null };
}

export interface ShopStoneView {
  type: string;
  type_label: string;
  count: number;
  carat: number | null;
  weight_label: string;
}

export interface ShopPieceDetail extends ShopPiece {
  description: string;
  gross_label: string;
  net_label: string;
  stone_weight_label: string;
  stones: ShopStoneView[];
  hallmark: { hallmarked: boolean; huid: string; text: string };
  certificate: string;
  /** The price line by line (metal, wastage, making, stones, hallmarking, GST); null without today's rates. */
  breakdown: PriceItCard | null;
  delivery_line: string;
  return_line: string;
  /** Four pieces like it: same category, close in weight and price, the same occasions. */
  similar: ShopPiece[];
  /** It can be bought online now. */
  can_buy: boolean;
  /** Why not, when it can't: "Someone is paying for this piece just now." */
  reason: string;
}

// ---------- Website: the cart and checkout ----------

/** POST /api/public/site/jewellery/shop/quote */
export interface ShopQuoteRequest {
  /** One to ten pieces. */
  piece_ids: string[];
  delivery: DeliveryKind;
  /** Six digits, for delivery. */
  pincode?: string;
  /** For collection: a store from ShopInfo.pickup.stores ("studio" or empty for the studio itself). */
  branch_id?: string;
}

export interface ShopLine {
  piece_id: string;
  tag: string;
  name: string;
  /** The kind of piece (a CATEGORIES key: "ring", "nose_pin"), for its art when there's no photo. */
  category: string;
  /** A purity key ("k22", "silver"): the metal its art is drawn in. */
  purity: string;
  category_label: string;
  purity_label: string;
  weight_label: string;
  photo_url: string | null;
  /** The piece's price with GST, exact. */
  price: Money;
  breakdown: PriceItCard;
}

export interface ShopUnavailable {
  piece_id: string;
  name: string;
  /** "Sold", "Someone is paying for it just now", "Not sold online". */
  reason: string;
}

export interface ShopTotals {
  /** The pieces' value before GST. */
  subtotal: Money;
  /** The delivery charge before GST. */
  shipping: Money;
  /** All GST: on the pieces and on delivery. */
  tax: Money;
  total: Money;
}

export interface ShopQuote extends ShopTotals {
  /** Every check passed: the buyer can go to checkout with this total. */
  ok: boolean;
  priced: boolean;
  lines: ShopLine[];
  unavailable: ShopUnavailable[];
  delivery: { kind: DeliveryKind; kind_label: string; ok: boolean; text: string; free: boolean };
  /** Collection point, for pickup. */
  store: ShopStore | null;
  pan: { needed: boolean; text: string };
  /** The rates the prices use: "22K at ₹11,780 a gram, 18K at ₹9,640 a gram, today's rates". */
  rates: { date: string; text: string };
  /** Why it can't be bought as it is, in plain sentences. Empty when ok. */
  problems: string[];
  /** Rows for the cart's summary, in order (see cartRows). */
  rows: ShopCartRow[];
}

/** POST /api/public/site/jewellery/shop/checkout */
export interface ShopCheckoutRequest extends ShopQuoteRequest {
  name: string;
  /** Indian mobile: the order's updates come on WhatsApp. */
  phone: string;
  email?: string;
  /** Full delivery address, for delivery. */
  address?: string;
  /** Needed when the total is above ₹2 lakh (ShopQuote.pan.needed): ABCDE1234F. */
  pan?: string;
  /** The buyer ticked that they've read the return and shipping policies and the terms. */
  agree: boolean;
  /** ShopQuote.total.amount as the buyer saw it. A different total now gives a 409 with the new quote. */
  expected_total: number;
  /** Honeypot: leave empty. */
  website?: string;
}

/** What the website needs to take the payment. */
export type ShopPaymentStart = ShopRazorpayStart | ShopTestStart;

/** Open Razorpay Checkout with these (key_id is the public key; the secret never leaves the server). */
export interface ShopRazorpayStart {
  gateway: "razorpay";
  key_id: string;
  /** Razorpay's order id: order_… */
  order_id: string;
  /** Paise. */
  amount: number;
  currency: "INR";
  name: string;
  description: string;
  prefill: { name: string; contact: string; email: string };
  notes: Record<string, string>;
  /** POST Razorpay's handler response here (ShopRazorpayVerifyRequest). */
  verify_url: string;
}

/** No gateway keys on this install: a clearly labelled test step instead. */
export interface ShopTestStart {
  gateway: "test";
  amount: number;
  /** "Test payment: no money moves." */
  title: string;
  text: string;
  /** POST { outcome } here (ShopTestPayRequest). */
  url: string;
  actions: { outcome: "paid" | "failed"; label: string }[];
}

export interface ShopCheckoutResponse {
  ok: true;
  /** "WEB/26-27/0001" */
  number: string;
  /** Signed, for GET /jewellery/shop/orders/:token; lasts 45 days. */
  token: string;
  /** The order's page on the website. */
  link: string;
  order: ShopOrderStatus;
  payment: ShopPaymentStart;
}

/** The 409 from checkout: the price changed since the quote, or a piece is no longer available. */
export interface ShopCheckoutProblem {
  error: string;
  code: "price_changed" | "unavailable";
  quote: ShopQuote;
}

/** POST /api/public/site/jewellery/shop/orders/:token/razorpay: Razorpay Checkout's handler response. */
export interface ShopRazorpayVerifyRequest {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

/** POST /api/public/site/jewellery/shop/orders/:token/test-pay */
export interface ShopTestPayRequest {
  outcome: "paid" | "failed";
}

export interface ShopPayAgainResponse {
  order: ShopOrderStatus;
  payment: ShopPaymentStart;
}

// ---------- An order, as its buyer sees it ----------

export interface ShopStep {
  key: "placed" | "paid" | "packed" | "shipped" | "ready_pickup" | "delivered" | "collected";
  label: string;
  done: boolean;
  /** Local datetime it happened, "" when not yet. */
  at: string;
  at_label: string;
}

export interface ShopOrderLineView {
  piece_id: string;
  tag: string;
  name: string;
  /** A CATEGORIES key and a purity key, for the piece's art when there's no photo. */
  category: string;
  purity: string;
  detail: string;
  photo_url: string | null;
  price: Money;
}

/** GET /api/public/site/jewellery/shop/orders/:token (and each order on the customer's page). */
export interface ShopOrderStatus extends ShopTotals {
  number: string;
  status: ShopOrderStatusKey;
  /** For the buyer: "Paid. We're packing it." */
  status_label: string;
  tone: string;
  placed_at: string;
  placed_label: string;
  delivery: DeliveryKind;
  delivery_label: string;
  name: string;
  address: string;
  pincode: string;
  store: ShopStore | null;
  lines: ShopOrderLineView[];
  payment: { gateway: ShopGateway; test: boolean; state: ShopPaymentState; state_label: string; method: string };
  /** While waiting for payment: when the pieces stop being held. */
  hold: { until: string; until_label: string; minutes_left: number } | null;
  tracking: { courier: string; awb: string; url: string } | null;
  steps: ShopStep[];
  /** The bill, once paid: a link to it. */
  bill: { number: string; link: string | null } | null;
  /** What happens next, in a sentence. */
  next: string;
  /** The return and exchange windows, once it's been delivered or collected; null before. */
  window: ShopReturnWindow | null;
  seller: ShopSeller;
  grievance: ShopGrievanceView;
}

/** How long a return or an exchange can be asked for, counted from delivery or collection. */
export interface ShopReturnWindow {
  /** The day it was delivered or collected. */
  from: string;
  /** The last day to ask for a return; "" when the shop takes no returns. */
  return_until: string;
  return_until_label: string;
  /** The last day to ask for an exchange; "" when the shop takes no exchanges. */
  exchange_until: string;
  exchange_until_label: string;
  /** The last day either can be asked for; "" with neither. */
  until: string;
  until_label: string;
  /** Can still be asked for today: inside the window, with no request already open on the order. */
  can_return: boolean;
  can_exchange: boolean;
  /** A request is open on the order. */
  open_request: boolean;
  /** "A return can be asked for until Tue 8 Dec, an exchange until Wed 16 Dec." */
  text: string;
}

// ---------- The customer's own page ----------

export interface ShopMeReturn {
  id: string;
  kind: "return" | "exchange";
  kind_label: string;
  reason_label: string;
  status: ShopReturnStatusKey;
  status_label: string;
  asked_on: string;
  asked_label: string;
  pieces: string[];
  refund: Money | null;
  team_note: string;
}

export interface ShopMeOrder extends ShopOrderStatus {
  id: string;
  /** Opens GET /jewellery/shop/orders/:token. */
  token: string;
  returns: ShopMeReturn[];
  /** What they can ask for now, and until when. */
  can: { return: boolean; exchange: boolean; until: string; until_label: string; text: string };
}

/** GET /api/public/me/:token/jewellery/shop/orders */
export interface ShopMeOrders {
  on: boolean;
  orders: ShopMeOrder[];
  /** The shop's windows as they stand (each order's own is in its `window`). */
  policy: { return_days: number; exchange_days: number; text: string };
  reasons: Option[];
  /** Photos a request can carry. */
  photos: { max: number; max_bytes: number; accept: string[] };
}

/** POST /api/public/me/:token/jewellery/shop/returns (JSON, or multipart with these fields and up to 3 "photo" files; piece_ids as a JSON list). */
export interface ShopReturnRequest {
  order_id: string;
  kind: "return" | "exchange";
  reason: string;
  note?: string;
  /** Which of the order's pieces; empty: all of them. */
  piece_ids?: string[];
}

export interface ShopReturnResponse {
  ok: true;
  reply: string;
  request: ShopMeReturn;
}

// ---------- Back office ----------

export interface ShopOrderRow {
  id: string;
  number: string;
  name: string;
  phone: string;
  customer_id: string;
  delivery: DeliveryKind;
  delivery_label: string;
  pieces: number;
  /** "Polki jhumkas and 1 more". */
  pieces_label: string;
  total: Money;
  status: ShopOrderStatusKey;
  status_label: string;
  tone: string;
  placed_at: string;
  placed_label: string;
  payment_state: ShopPaymentState;
  /** Tracking number, when shipped. */
  awb: string;
  /** A paid order cancelled before the refund was recorded. */
  refund_due: boolean;
  /** How long ago it was placed: "25 minutes ago", "3 days ago". */
  age_label: string;
  /** While waiting for payment: when the pieces stop being held. */
  hold: { until: string; until_label: string; minutes_left: number } | null;
}

/** GET /api/jewellery/shop/orders */
export interface ShopOrderList {
  items: ShopOrderRow[];
  /** Every status, with how many orders are in it (all of them, whatever the filter). */
  counts: { status: ShopOrderStatusKey; label: string; tone: string; count: number }[];
  /** Orders to act on: paid and not packed, packed and not sent, refunds due. */
  todo: { to_pack: number; to_send: number; refunds_due: number; returns_open: number };
  total: number;
}

export interface ShopTimelineItem {
  at: string;
  at_label: string;
  /** "shop:shipped" */
  action: string;
  text: string;
  /** Who did it, "" for the website or the gateway. */
  by: string;
}

export interface ShopAction {
  key: ShopActionKey;
  /** What the button says: "Mark as shipped". */
  label: string;
  /** A line beside it saying what happens. */
  hint: string;
  /** Asks for fields first (ship: courier and tracking; refund: reference). */
  form: "none" | "ship" | "ready" | "cancel" | "refund";
}

export type ShopActionKey = "pack" | "ship" | "ready" | "delivered" | "collected" | "cancel" | "refund";

/** GET /api/jewellery/shop/orders/:id */
export interface ShopOrderDetail {
  id: string;
  number: string;
  status: ShopOrderStatusKey;
  status_label: string;
  tone: string;
  customer: { id: string; name: string; phone: string; email: string; pan_on_file: boolean };
  name: string;
  phone: string;
  email: string;
  delivery: DeliveryKind;
  delivery_label: string;
  address: string;
  pincode: string;
  store: ShopStore | null;
  pan: string;
  /** Each piece with where it is now; `photo` is its file id for /api/files/:id ("" without one). */
  lines: (ShopOrderLineView & { status: string; status_label: string; breakdown: PriceItCard; photo: string })[];
  /** The steps the order goes through (as the buyer sees them), with when each happened. */
  steps: ShopStep[];
  /** What happens next, in a sentence, as the buyer is told. */
  next: string;
  /** While waiting for payment: when the pieces stop being held. */
  hold: { until: string; until_label: string; minutes_left: number } | null;
  /** The return and exchange windows, once delivered or collected. */
  window: ShopReturnWindow | null;
  /** For collection: the stores it can be made ready at. */
  pickup_stores: ShopStore[];
  totals: ShopTotals;
  /** The rates the prices used. */
  rates: { date: string; text: string };
  payment: {
    gateway: ShopGateway;
    test: boolean;
    state: ShopPaymentState;
    state_label: string;
    method: string;
    order_ref: string;
    payment_ref: string;
    at: string;
    attempts: number;
    refunds: ShopRefundRow[];
    refunded: Money;
  };
  placed_at: string;
  placed_label: string;
  hold_until: string;
  tracking: { courier: string; awb: string; url: string } | null;
  bill: { id: string; number: string; status: string; total: Money; paid: Money } | null;
  returns: ShopReturnRow[];
  timeline: ShopTimelineItem[];
  actions: ShopAction[];
  notes: string;
  /** A sentence on anything the team must do by hand (a refund to send, a credit note). */
  attention: string;
}

/** GET /api/jewellery/shop/orders/:id/link: the buyer's own order page, signed like the one checkout gives them. */
export interface ShopOrderLink {
  link: string;
  /** The link's last day. */
  expires: string;
  expires_label: string;
}

/** GET /api/jewellery/shop/setup: what Settings → Online shop shows beside the settings. */
export interface ShopSetup {
  /** "razorpay" with the keys set as Worker secrets, else "test". Never the keys themselves. */
  gateway: ShopGateway;
  /** The webhook secret is set too, so Razorpay's events are checked and accepted. */
  webhook_ready: boolean;
  /** The address to give Razorpay for its webhook. */
  webhook_url: string;
  pieces: {
    /** Pieces switched on for the online shop and shown on the website, in stock or held. */
    on_shop: number;
    /** Of those, in stock and free to buy now. */
    for_sale: number;
  };
}

export interface ShopRefundRow {
  amount: number;
  reference: string;
  at: string;
  by: string;
  return_id: string;
}

export interface ShopActionResult {
  order: ShopOrderDetail;
  /** WhatsApp messages sent or drafted for the customer. */
  told: number;
  /** What to do next by hand, when there's something: "Give a credit note for bill INV/…". */
  note: string;
}

/** POST /api/jewellery/shop/orders/:id/ship */
export interface ShopShipRequest {
  courier: string;
  awb: string;
  /** https:// link to the courier's tracking page. */
  tracking_url?: string;
}

/** POST /api/jewellery/shop/orders/:id/ready */
export interface ShopReadyRequest {
  /** Where it can be collected (stores module), when it isn't the order's own store. */
  branch_id?: string;
}

/** POST /api/jewellery/shop/orders/:id/cancel */
export interface ShopCancelRequest {
  reason: string;
}

/** POST /api/jewellery/shop/orders/:id/refund: the whole amount paid, sent back through the gateway or the bank. */
export interface ShopRefundRequest {
  /** The gateway's refund id or the bank reference. */
  reference: string;
  note?: string;
}

export interface ShopReturnRow {
  id: string;
  order_id: string;
  order_number: string;
  name: string;
  kind: "return" | "exchange";
  kind_label: string;
  reason: string;
  reason_label: string;
  status: ShopReturnStatusKey;
  status_label: string;
  tone: string;
  asked_on: string;
  asked_label: string;
  pieces: { piece_id: string; tag: string; name: string }[];
  refund: Money | null;
}

/** GET /api/jewellery/shop/returns */
export interface ShopReturnList {
  items: ShopReturnRow[];
  counts: { status: ShopReturnStatusKey; label: string; tone: string; count: number }[];
}

export type ShopReturnActionKey = "approve" | "decline" | "received" | "refund" | "exchange";

/** GET /api/jewellery/shop/returns/:id */
export interface ShopReturnDetail extends ShopReturnRow {
  customer_id: string;
  note: string;
  team_note: string;
  refund_ref: string;
  /** Opened with /api/files/:id. */
  photos: { id: string; url: string }[];
  /** How much is left to refund on the order. */
  refundable: Money;
  actions: { key: ShopReturnActionKey; label: string; hint: string; form: "none" | "note" | "refund" }[];
  order: { id: string; number: string; status: string; status_label: string; total: Money; bill_number: string };
}

/** POST /returns/:id/approve, /decline, /exchange */
export interface ShopReturnNoteRequest {
  /** Sent to the customer with the update. Needed to decline. */
  note?: string;
}

/** POST /returns/:id/refund */
export interface ShopReturnRefundRequest {
  /** Paise, at most ShopReturnDetail.refundable. */
  amount: number;
  reference: string;
}

export interface ShopReturnActionResult {
  request: ShopReturnDetail;
  told: number;
  note: string;
}

// ---------- Words ----------

/** What the buyer is told for each status. */
export const SHOP_STATUS_WORDS: Record<ShopOrderStatusKey, string> = {
  pending_payment: "Waiting for your payment",
  paid: "Paid. We're getting it ready",
  packed: "Packed, ready to send",
  shipped: "On its way",
  ready_pickup: "Ready to collect",
  delivered: "Delivered",
  collected: "Collected",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

/** The team's word for a status (from erp.ts). */
export const shopStatusLabel = (status: string) => optionLabel(SHOP_ORDER_STATUSES, status);
/** The buyer's word for a status. */
export const shopStatusWord = (status: string) => SHOP_STATUS_WORDS[status as ShopOrderStatusKey] ?? shopStatusLabel(status);
export const shopStatusTone = (status: string) => SHOP_ORDER_STATUSES.find((o) => o.value === status)?.tone ?? "neutral";
export const deliveryLabel = (kind: string) => optionLabel(DELIVERY_KINDS, kind);
export const paymentStateLabel = (state: string) => optionLabel(PAYMENT_STATES, state);
export const returnStatusLabel = (status: string) => optionLabel(RETURN_STATUSES, status);
export const returnStatusTone = (status: string) => RETURN_STATUSES.find((o) => o.value === status)?.tone ?? "neutral";
export const returnKindLabel = (kind: string) => optionLabel(RETURN_KINDS, kind);
export const returnReasonLabel = (reason: string) => optionLabel(RETURN_REASONS, reason);

/** Statuses an order is still open in (the team has something to do, or the buyer is paying). */
export const SHOP_OPEN: ShopOrderStatusKey[] = ["pending_payment", "paid", "packed", "shipped", "ready_pickup"];
/** Statuses that hold the pieces for the order. */
export const SHOP_HOLDING: ShopOrderStatusKey[] = ["pending_payment", "paid", "packed", "shipped", "ready_pickup"];

// ---------- Actions: one rule for the buttons and the server ----------

const ACTIONS: Record<ShopActionKey, Omit<ShopAction, "key">> = {
  pack: { label: "Mark as packed", hint: "When it's checked, boxed and sealed with its bill. The customer gets a WhatsApp message.", form: "none" },
  ship: { label: "Mark as shipped", hint: "Add the courier and tracking number; the customer gets them on WhatsApp.", form: "ship" },
  ready: { label: "Mark as ready to collect", hint: "The customer is told on WhatsApp where to collect it, with the store's hours.", form: "ready" },
  delivered: { label: "Mark as delivered", hint: "When the courier confirms delivery. The return window starts today.", form: "none" },
  collected: { label: "Mark as collected", hint: "When the customer has collected it, after checking their ID. The return window starts today.", form: "none" },
  cancel: { label: "Cancel the order", hint: "The pieces go back in stock. A paid order then needs its refund recorded.", form: "cancel" },
  refund: { label: "Record the refund", hint: "After sending the whole amount back through the gateway or the bank. The customer is told on WhatsApp.", form: "refund" },
};

/** What the team can do next on an online order. */
export function shopActionsFor(o: { status: string; delivery: string; payment_state: string; refunded?: number; total?: number }): ShopAction[] {
  const keys: ShopActionKey[] = [];
  const paid = o.payment_state === "paid";
  const ship = o.delivery !== "pickup";
  switch (o.status) {
    case "pending_payment":
      keys.push("cancel");
      break;
    case "paid":
      keys.push("pack", ship ? "ship" : "ready", "cancel");
      break;
    case "packed":
      keys.push(ship ? "ship" : "ready", "cancel");
      break;
    case "shipped":
      keys.push("delivered");
      break;
    case "ready_pickup":
      keys.push("collected", "cancel");
      break;
    case "cancelled":
      if (paid && (o.refunded ?? 0) < (o.total ?? 1)) keys.push("refund");
      break;
  }
  return keys.map((key) => ({ key, ...ACTIONS[key] }));
}

const RETURN_ACTIONS: Record<ShopReturnActionKey, { label: string; hint: string; form: "none" | "note" | "refund" }> = {
  approve: { label: "Approve the request", hint: "The customer is told on WhatsApp how to send the pieces back, with your note.", form: "note" },
  decline: { label: "Decline the request", hint: "Say why in the note: it's sent to the customer.", form: "note" },
  received: { label: "Mark as received", hint: "When the pieces are back and checked. They go back in stock.", form: "none" },
  refund: { label: "Record the refund", hint: "After sending the money back. Give a credit note for the bill in your accounts.", form: "refund" },
  exchange: { label: "Mark as exchanged", hint: "When the customer has chosen their new piece; bill it in the store as usual.", form: "note" },
};

/** What the team can do next on a return or exchange. */
export function returnActionsFor(r: { status: string; kind: string }) {
  const keys: ShopReturnActionKey[] = r.status === "requested" ? ["approve", "decline"] : r.status === "approved" ? ["received"] : r.status === "received" ? [r.kind === "exchange" ? "exchange" : "refund"] : [];
  return keys.map((key) => ({ key, ...RETURN_ACTIONS[key] }));
}

// ---------- Price bands and sorts ----------

export const PRICE_BANDS: { value: string; label: string; min: number | null; max: number | null }[] = [
  { value: "under_25k", label: "Under ₹25,000", min: null, max: 2_500_000 },
  { value: "25k_50k", label: "₹25,000 to ₹50,000", min: 2_500_000, max: 5_000_000 },
  { value: "50k_1l", label: "₹50,000 to ₹1 lakh", min: 5_000_000, max: 10_000_000 },
  { value: "1l_2l", label: "₹1 lakh to ₹2 lakh", min: 10_000_000, max: 20_000_000 },
  { value: "above_2l", label: "Above ₹2 lakh", min: 20_000_000, max: null },
];

/** Is a price (paise) in a band? Bands include their lower bound and exclude the upper one. */
export const inBand = (band: (typeof PRICE_BANDS)[number], price: number) => (band.min === null || price >= band.min) && (band.max === null || price < band.max);

export const SHOP_SORTS: { value: ShopSort; label: string }[] = [
  { value: "featured", label: "Our picks first" },
  { value: "price_asc", label: "Price, low to high" },
  { value: "price_desc", label: "Price, high to low" },
  { value: "weight_asc", label: "Lightest first" },
  { value: "new", label: "Newest first" },
];

export const isShopSort = (v: unknown): v is ShopSort => SHOP_SORTS.some((s) => s.value === v);

// ---------- PIN codes and delivery ----------

/** An Indian PIN code: six digits, not starting with 0 or 9. */
export const isPincode = (v: unknown): v is string => typeof v === "string" && /^[1-8]\d{5}$/.test(v.trim());

/** Does the shop deliver to this PIN code? */
export function deliversTo(s: Pick<ShopSettings, "delivery_area" | "delivery_pins">, pin: string): boolean {
  if (!isPincode(pin)) return false;
  return s.delivery_area === "india" || s.delivery_pins.some((p) => pin.trim().startsWith(p));
}

/** "Anywhere in India", or "PIN codes starting 500, 501 and 502". */
export function areasText(s: Pick<ShopSettings, "delivery_area" | "delivery_pins">): string {
  if (s.delivery_area === "india") return "Anywhere in India";
  const p = s.delivery_pins;
  if (!p.length) return "Nowhere yet";
  const list = p.length > 1 ? `${p.slice(0, -1).join(", ")} and ${p[p.length - 1]}` : p[0]!;
  return `PIN codes starting ${list}`;
}

/** The delivery charge (paise, before GST) on pieces worth `goods` (paise, with GST). */
export function deliveryChargeFor(s: Pick<ShopSettings, "delivery_charge" | "free_delivery_above">, goods: number, kind: DeliveryKind): number {
  if (kind === "pickup" || s.delivery_charge <= 0) return 0;
  if (s.free_delivery_above !== null && s.free_delivery_above > 0 && goods >= s.free_delivery_above) return 0;
  return s.delivery_charge;
}

/** "Free insured delivery across India." / "Insured delivery ₹500; free on orders of ₹50,000 or more." */
export function deliveryText(s: Pick<ShopSettings, "delivery_charge" | "free_delivery_above" | "delivery_area" | "delivery_pins">): string {
  const where = s.delivery_area === "india" ? "across India" : `to ${areasText(s)}`;
  if (s.delivery_charge <= 0) return `Free insured delivery ${where}.`;
  const free = s.free_delivery_above ? `; free on orders of ${money(s.free_delivery_above)} or more` : "";
  return `Insured delivery ${where}, ${money(s.delivery_charge)} plus GST${free}.`;
}

/** "Returns within 7 days of delivery, exchanges within 15 days." */
export function returnsText(s: Pick<ShopSettings, "return_days" | "exchange_days">): string {
  const r = s.return_days;
  const e = s.exchange_days;
  if (!r && !e) return "Online orders can't be returned or exchanged.";
  if (r && !e) return `Returns within ${r} ${r === 1 ? "day" : "days"} of delivery or collection. No exchanges.`;
  if (!r && e) return `Exchanges within ${e} ${e === 1 ? "day" : "days"} of delivery or collection. No returns for a refund.`;
  return `Returns within ${r} ${r === 1 ? "day" : "days"} of delivery or collection, exchanges within ${e} days.`;
}

// ---------- PAN ----------

/** A PAN: five letters, four digits, a letter (ABCDE1234F). */
export const isPanFormat = (v: unknown): v is string => typeof v === "string" && /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v.trim().toUpperCase());

/** Online orders above the limit need the buyer's PAN (Form 60 is only possible in the store). */
export const shopNeedsPan = (total: number, limit: number) => total > limit;

// ---------- The cart's summary ----------

export interface ShopCartRow {
  key: "pieces" | "delivery" | "gst" | "total";
  label: string;
  amount: Money;
  /** "Free" for free delivery. */
  note: string;
}

/** The cart's summary rows, in order: pieces, delivery, GST, total. */
export function cartRows(t: { subtotal: number; shipping: number; tax: number; total: number; pieces: number; kind: DeliveryKind }): ShopCartRow[] {
  const m = (amount: number): Money => ({ amount, label: money(amount) });
  return [
    { key: "pieces", label: t.pieces === 1 ? "1 piece, before GST" : `${t.pieces} pieces, before GST`, amount: m(t.subtotal), note: "" },
    { key: "delivery", label: t.kind === "pickup" ? "Collect from the store" : "Insured delivery", amount: m(t.shipping), note: t.shipping ? "" : "Free" },
    { key: "gst", label: "GST", amount: m(t.tax), note: "" },
    { key: "total", label: "Total", amount: m(t.total), note: "" },
  ];
}

/** Days from one date to another, counting the end (a window of 7 days from the 1st ends on the 8th). */
export function windowUntil(from: string, days: number): string {
  const d = new Date(`${from}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
