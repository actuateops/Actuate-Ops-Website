// Jewellery OS's switchable ERP modules, beyond the studio core: the online
// shop (orders placed and paid on the website, returns), branches (stores,
// stock transfers), purchases and suppliers, tags and stock checks, accounts
// and GST (the day's close), and campaigns and loyalty points. Each kind of
// record belongs to one module, so a studio that switches a module off
// never sees its records, and a role sees only what its access allows.
//
// Same units as entities.ts: weights are whole milligrams, rates paise a
// gram, money whole paise. Fields the platform sets (numbers, totals paid,
// payment results) are protected in ERP_PROTECTED.
import { opts, type EntityDef, type FieldDef } from "../../schema.ts";
import { CATEGORIES, PURITY_OPTIONS } from "./entities.ts";

// ---------- Online shop ----------
export const SHOP_ORDER_STATUSES = opts(
  ["pending_payment", "Waiting for payment", "warn"],
  ["paid", "Paid, to pack", "info"],
  ["packed", "Packed", "brand"],
  ["shipped", "Shipped", "brand"],
  ["ready_pickup", "Ready to collect", "good"],
  ["delivered", "Delivered", "good"],
  ["collected", "Collected", "good"],
  ["cancelled", "Cancelled", "neutral"],
  ["refunded", "Refunded", "bad"],
);
export const DELIVERY_KINDS = opts(["ship", "Insured delivery"], ["pickup", "Collect from the store"]);
export const PAYMENT_STATES = opts(["created", "Started", "neutral"], ["paid", "Paid", "good"], ["failed", "Failed", "bad"], ["refunded", "Refunded", "warn"]);
export const RETURN_KINDS = opts(["return", "Return for a refund"], ["exchange", "Exchange"]);
export const RETURN_REASONS = opts(["size", "Doesn't fit"], ["look", "Looks different from the photos"], ["damaged", "Arrived damaged"], ["changed_mind", "Changed my mind"], ["other", "Something else"]);
export const RETURN_STATUSES = opts(["requested", "Asked for", "warn"], ["approved", "Approved, to come back", "info"], ["received", "Back in the store", "brand"], ["refunded", "Refunded", "good"], ["exchanged", "Exchanged", "good"], ["rejected", "Declined", "neutral"]);

const shoporder: EntityDef = {
  name: "shoporder",
  module: "shop",
  label: "Online order",
  plural: "Online orders",
  titleKey: "number",
  sort: "-start",
  number: { key: "number", prefix: "WEB", fy: true, byToday: true },
  promote: { ref: "customer_id", parent: "branch_id", day: "placed_on", start: "placed_at", amount: "total" },
  statuses: SHOP_ORDER_STATUSES,
  fields: [
    { key: "number", label: "Order", type: "text", readOnly: true, list: true, search: true },
    { key: "customer_id", label: "Customer", type: "ref", ref: "customer", readOnly: true },
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true, max: 120 },
    { key: "phone", label: "Mobile", type: "phone", required: true, list: true, search: true },
    { key: "email", label: "Email", type: "email" },
    { key: "delivery", label: "Delivery", type: "select", options: DELIVERY_KINDS, default: "ship", list: true },
    { key: "address", label: "Delivery address", type: "textarea", wide: true },
    { key: "pincode", label: "PIN code", type: "text", max: 6 },
    { key: "branch_id", label: "Store", type: "ref", ref: "branch", hint: "Where it's packed, or collected from." },
    { key: "pan", label: "PAN", type: "text", max: 10, hint: "Needed on orders above ₹2 lakh." },
    // [{ piece_id, tag, name, category, purity, net, photo, breakdown: PriceBreakdown }]
    { key: "lines", label: "Pieces", type: "json", hidden: true },
    // The rates the prices were worked out at, and when.
    { key: "rates", label: "Rates used", type: "json", hidden: true },
    { key: "subtotal", label: "Value before GST", type: "money", readOnly: true },
    { key: "tax", label: "GST", type: "money", readOnly: true },
    { key: "shipping", label: "Delivery charge", type: "money", readOnly: true },
    { key: "total", label: "Total", type: "money", readOnly: true, list: true },
    // { gateway: "test" | "razorpay", order_ref, payment_ref, state, at, method }
    { key: "payment", label: "Payment", type: "json", hidden: true },
    { key: "placed_at", label: "Placed", type: "datetime", readOnly: true, list: true },
    { key: "placed_on", label: "Placed on", type: "date", hidden: true },
    { key: "hold_until", label: "Pieces held until", type: "datetime", hidden: true },
    { key: "courier", label: "Courier", type: "text", max: 60 },
    { key: "awb", label: "Tracking number", type: "text", max: 40, search: true },
    { key: "tracking_url", label: "Tracking link", type: "text", max: 300, more: true },
    { key: "invoice_id", label: "Bill", type: "ref", ref: "invoice", hidden: true },
    { key: "notes", label: "Notes for the team", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: SHOP_ORDER_STATUSES, default: "pending_payment", list: true },
  ],
};

const returnreq: EntityDef = {
  name: "returnreq",
  module: "shop",
  label: "Return or exchange",
  plural: "Returns and exchanges",
  titleKey: "order_number",
  sort: "-updated",
  promote: { parent: "shoporder_id", ref: "customer_id", day: "asked_on", amount: "refund" },
  statuses: RETURN_STATUSES,
  fields: [
    { key: "shoporder_id", label: "Online order", type: "ref", ref: "shoporder", required: true },
    { key: "order_number", label: "Order", type: "text", readOnly: true, list: true, search: true },
    { key: "customer_id", label: "Customer", type: "ref", ref: "customer", readOnly: true },
    { key: "name", label: "Customer", type: "text", readOnly: true, list: true, search: true },
    { key: "piece_ids", label: "Pieces", type: "json", hidden: true },
    { key: "kind", label: "They want", type: "select", options: RETURN_KINDS, default: "return", list: true },
    { key: "reason", label: "Why", type: "select", options: RETURN_REASONS, list: true },
    { key: "note", label: "Their note", type: "textarea", wide: true },
    { key: "photos", label: "Photos", type: "json", hidden: true },
    { key: "asked_on", label: "Asked on", type: "date", readOnly: true, list: true },
    { key: "refund", label: "Refund", type: "money", list: true },
    { key: "refund_ref", label: "Refund reference", type: "text", max: 60, more: true },
    { key: "team_note", label: "Note for the customer", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: RETURN_STATUSES, default: "requested", list: true },
  ],
};

// ---------- Branches ----------
export const BRANCH_STATUSES = opts(["open", "Open", "good"], ["closed", "Closed", "neutral"]);
export const TRANSFER_STATUSES = opts(["sent", "On the way", "warn"], ["received", "Received", "good"], ["cancelled", "Cancelled", "neutral"]);

const branch: EntityDef = {
  name: "branch",
  module: "branches",
  label: "Store",
  plural: "Stores",
  titleKey: "name",
  sort: "title",
  statuses: BRANCH_STATUSES,
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true, max: 80, placeholder: "Banjara Hills" },
    { key: "code", label: "Short code", type: "text", required: true, max: 4, list: true, hint: "Two to four letters, used on tags and bills: BH." },
    { key: "main", label: "Main store", type: "boolean", hint: "Where stock and settings start. Only one store is the main one." },
    { key: "address", label: "Address", type: "textarea", wide: true },
    { key: "phone", label: "Phone", type: "phone", list: true },
    { key: "gstin", label: "GSTIN", type: "text", max: 15, more: true, hint: "If this store is registered separately." },
    { key: "manager", label: "Manager", type: "user", list: true },
    { key: "hours", label: "Hours", type: "text", max: 120, more: true, placeholder: "11 am to 8.30 pm, closed Tuesdays" },
    { key: "pickup", label: "Customers can collect online orders here", type: "boolean", default: true },
    { key: "status", label: "Status", type: "select", options: BRANCH_STATUSES, default: "open", list: true },
  ],
};

const transfer: EntityDef = {
  name: "transfer",
  module: "branches",
  label: "Stock transfer",
  plural: "Stock transfers",
  titleKey: "number",
  sort: "-day",
  number: { key: "number", prefix: "TR", fy: true },
  promote: { parent: "from_branch", ref: "to_branch", day: "date" },
  statuses: TRANSFER_STATUSES,
  fields: [
    { key: "number", label: "Transfer", type: "text", readOnly: true, list: true, search: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "from_branch", label: "From", type: "ref", ref: "branch", required: true, list: true },
    { key: "to_branch", label: "To", type: "ref", ref: "branch", required: true, list: true },
    // [{ piece_id, tag, name, purity, net }]
    { key: "pieces", label: "Pieces", type: "json", hidden: true },
    { key: "count", label: "Pieces", type: "number", readOnly: true, list: true },
    { key: "net", label: "Net weight (mg)", type: "number", readOnly: true },
    { key: "carried_by", label: "Carried by", type: "text", max: 80 },
    { key: "sent_by", label: "Sent by", type: "user", readOnly: true },
    { key: "received_by", label: "Received by", type: "user", readOnly: true },
    { key: "received_at", label: "Received at", type: "datetime", readOnly: true },
    { key: "note", label: "Note", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: TRANSFER_STATUSES, default: "sent", list: true },
  ],
};

// ---------- Purchases and suppliers ----------
export const SUPPLIER_KINDS = opts(["bullion", "Bullion dealer"], ["manufacturer", "Manufacturer or wholesaler"], ["stones", "Stone dealer"], ["refiner", "Refiner"], ["other", "Other"]);
export const PURCHASE_KINDS = opts(["bullion", "Bullion"], ["finished", "Finished jewellery"], ["stones", "Stones"], ["other", "Other"]);
export const PURCHASE_STATUSES = opts(["draft", "Draft", "neutral"], ["received", "Received, to pay", "warn"], ["part_paid", "Partly paid", "info"], ["paid", "Paid", "good"], ["cancelled", "Cancelled", "neutral"]);

const supplier: EntityDef = {
  name: "supplier",
  module: "purchases",
  label: "Supplier",
  plural: "Suppliers",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true, max: 120 },
    { key: "kind", label: "Supplies", type: "select", options: SUPPLIER_KINDS, default: "manufacturer", list: true },
    { key: "contact", label: "Contact person", type: "text", max: 80 },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true },
    { key: "email", label: "Email", type: "email", more: true },
    { key: "gstin", label: "GSTIN", type: "text", max: 15, list: true },
    { key: "pan", label: "PAN", type: "text", max: 10, more: true },
    { key: "address", label: "Address", type: "textarea", more: true },
    { key: "terms_days", label: "Pays within (days)", type: "number", min: 0, max: 365, default: 30, more: true },
    // Fine metal owed to or by the supplier, by purity key, in mg (positive: the studio owes metal).
    { key: "metal", label: "Metal balance", type: "json", hidden: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
  ],
};

const purchaseLine: FieldDef[] = [
  { key: "desc", label: "Item", type: "text", required: true, max: 120 },
  { key: "category", label: "Category", type: "select", options: CATEGORIES },
  { key: "purity", label: "Metal", type: "select", options: PURITY_OPTIONS },
  { key: "gross", label: "Gross (mg)", type: "number", min: 0, max: 100_000_000 },
  { key: "net", label: "Net (mg)", type: "number", min: 0, max: 100_000_000 },
  { key: "rate", label: "Rate, a gram", type: "money" },
  { key: "making", label: "Making", type: "money" },
  { key: "stones", label: "Stones", type: "money" },
  { key: "amount", label: "Amount", type: "money", required: true },
  { key: "tag", label: "Tag given", type: "text", max: 30, readOnly: true },
];

const purchase: EntityDef = {
  name: "purchase",
  module: "purchases",
  label: "Purchase",
  plural: "Purchases",
  titleKey: "number",
  sort: "-day",
  number: { key: "number", prefix: "PB", fy: true },
  promote: { ref: "supplier_id", parent: "branch_id", day: "date", amount: "total" },
  statuses: PURCHASE_STATUSES,
  amount: (d) => Number(d.total ?? 0),
  fields: [
    { key: "number", label: "Purchase", type: "text", readOnly: true, list: true, search: true },
    { key: "supplier_id", label: "Supplier", type: "ref", ref: "supplier", required: true },
    { key: "supplier_name", label: "Supplier", type: "text", readOnly: true, list: true, search: true },
    { key: "bill_no", label: "Their bill number", type: "text", max: 40, list: true, search: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "kind", label: "What", type: "select", options: PURCHASE_KINDS, default: "finished", list: true },
    { key: "branch_id", label: "Received at", type: "ref", ref: "branch" },
    { key: "lines", label: "Items", type: "items", columns: purchaseLine, wide: true },
    { key: "subtotal", label: "Before GST", type: "money", readOnly: true },
    { key: "tax", label: "GST", type: "money", readOnly: true },
    { key: "total", label: "Total", type: "money", readOnly: true, list: true },
    { key: "paid", label: "Paid", type: "money", readOnly: true },
    // [{ date, amount, mode, reference }] and fine metal given against the bill.
    { key: "payments", label: "Payments", type: "json", hidden: true },
    { key: "metal_given", label: "Metal given", type: "json", hidden: true },
    { key: "due", label: "Due by", type: "date", more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: PURCHASE_STATUSES, default: "draft", list: true },
  ],
};

// ---------- Tags and stock check ----------
export const STOCKCHECK_STATUSES = opts(["open", "Counting", "warn"], ["closed", "Done", "good"], ["cancelled", "Cancelled", "neutral"]);

const stockcheck: EntityDef = {
  name: "stockcheck",
  module: "stocktake",
  label: "Stock check",
  plural: "Stock checks",
  titleKey: "number",
  sort: "-day",
  number: { key: "number", prefix: "SC", fy: true },
  promote: { parent: "branch_id", day: "date" },
  statuses: STOCKCHECK_STATUSES,
  fields: [
    { key: "number", label: "Check", type: "text", readOnly: true, list: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "branch_id", label: "Store", type: "ref", ref: "branch", list: true },
    { key: "scope", label: "What's counted", type: "select", options: [{ value: "all", label: "All stock" }, ...CATEGORIES], default: "all", list: true },
    // Tags expected when the check started, tags scanned, and tags scanned that weren't expected.
    { key: "expected", label: "Expected", type: "json", hidden: true },
    { key: "seen", label: "Scanned", type: "json", hidden: true },
    { key: "extra", label: "Not expected", type: "json", hidden: true },
    { key: "counts", label: "Counts", type: "json", hidden: true },
    { key: "started_by", label: "Started by", type: "user", readOnly: true },
    { key: "closed_at", label: "Finished", type: "datetime", readOnly: true },
    { key: "note", label: "Note", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: STOCKCHECK_STATUSES, default: "open", list: true },
  ],
};

// ---------- Accounts and GST ----------
const dayclose: EntityDef = {
  name: "dayclose",
  module: "ledger",
  label: "Day's close",
  plural: "Day's closes",
  titleKey: "date",
  sort: "-day",
  promote: { parent: "branch_id", day: "date", amount: "difference" },
  fields: [
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "branch_id", label: "Store", type: "ref", ref: "branch", list: true },
    { key: "opening", label: "Cash at the start", type: "money", list: true },
    { key: "cash_in", label: "Cash taken", type: "money", readOnly: true },
    { key: "cash_out", label: "Cash paid out", type: "money" },
    { key: "expected", label: "Cash expected", type: "money", readOnly: true, list: true },
    { key: "counted", label: "Cash counted", type: "money", required: true, list: true },
    { key: "difference", label: "Difference", type: "money", readOnly: true, list: true, min: -100_000_000_000, hint: "Counted less expected: below zero means short." },
    { key: "by_mode", label: "Takings by way of paying", type: "json", hidden: true },
    { key: "closed_by", label: "Closed by", type: "user", readOnly: true },
    { key: "note", label: "Note", type: "textarea" },
  ],
};

// ---------- Campaigns and loyalty ----------
export const SEGMENTS = opts(
  ["all_ok", "Everyone who said yes to offers"],
  ["birthday_month", "Birthdays this month"],
  ["anniversary_month", "Anniversaries this month"],
  ["bridal", "Bridal enquiries"],
  ["plan_holders", "Savings plan members"],
  ["lapsed", "Haven't bought in a year"],
  ["big_buyers", "Bought ₹1 lakh or more this year"],
  ["points", "Have loyalty points to use"],
);
export const CAMPAIGN_STATUSES = opts(["draft", "Draft", "neutral"], ["scheduled", "Scheduled", "info"], ["sent", "Sent", "good"], ["cancelled", "Cancelled", "neutral"]);
export const POINT_KINDS = opts(["earn", "Earned", "good"], ["redeem", "Used", "info"], ["adjust", "Adjusted", "neutral"], ["expire", "Expired", "warn"]);

const campaign: EntityDef = {
  name: "campaign",
  module: "marketing",
  label: "Campaign",
  plural: "Campaigns",
  titleKey: "name",
  sort: "-updated",
  promote: { day: "send_on" },
  statuses: CAMPAIGN_STATUSES,
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true, max: 120, placeholder: "Akshaya Tritiya preview" },
    { key: "segment", label: "Who gets it", type: "select", options: SEGMENTS, required: true, list: true },
    { key: "template", label: "Message", type: "text", hidden: true },
    { key: "text", label: "What it says", type: "textarea", required: true, wide: true, max: 900 },
    { key: "link", label: "Link to open", type: "select", options: opts(["none", "No link"], ["shop", "The online shop"], ["consult", "Book a consultation"], ["me", "Their own page"]), default: "shop" },
    { key: "send_on", label: "Send on", type: "date", list: true },
    { key: "audience", label: "People", type: "number", readOnly: true, list: true },
    { key: "sent", label: "Sent", type: "number", readOnly: true },
    { key: "replies", label: "Replies", type: "number", readOnly: true, list: true },
    { key: "sent_by", label: "Sent by", type: "user", readOnly: true },
    { key: "status", label: "Status", type: "select", options: CAMPAIGN_STATUSES, default: "draft", list: true },
  ],
};

const points: EntityDef = {
  name: "points",
  module: "marketing",
  label: "Loyalty points",
  plural: "Loyalty points",
  titleKey: "customer_name",
  sort: "-day",
  promote: { parent: "customer_id", ref: "invoice_id", day: "date" },
  fields: [
    { key: "customer_id", label: "Customer", type: "ref", ref: "customer", required: true },
    { key: "customer_name", label: "Customer", type: "text", readOnly: true, list: true, search: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "kind", label: "What", type: "select", options: POINT_KINDS, required: true, list: true },
    { key: "points", label: "Points", type: "number", required: true, min: -1_000_000, max: 1_000_000, list: true },
    { key: "invoice_id", label: "Bill", type: "ref", ref: "invoice", readOnly: true },
    { key: "note", label: "Note", type: "text", max: 200, list: true },
  ],
};

export const ERP_ENTITIES: EntityDef[] = [shoporder, returnreq, branch, transfer, supplier, purchase, stockcheck, dayclose, campaign, points];

/** Fields only the platform sets on the ERP records. */
export const ERP_PROTECTED: Record<string, string[]> = {
  shoporder: ["number", "lines", "rates", "subtotal", "tax", "shipping", "total", "payment", "placed_at", "placed_on", "hold_until", "invoice_id", "customer_id"],
  returnreq: ["order_number", "customer_id", "name", "piece_ids", "photos", "asked_on"],
  transfer: ["pieces", "count", "net", "sent_by", "received_by", "received_at"],
  supplier: ["metal"],
  purchase: ["subtotal", "tax", "total", "paid", "payments", "metal_given", "supplier_name"],
  stockcheck: ["expected", "seen", "extra", "counts", "started_by", "closed_at"],
  dayclose: ["cash_in", "expected", "difference", "by_mode", "closed_by"],
  campaign: ["audience", "sent", "replies", "sent_by", "template"],
  points: ["customer_name", "invoice_id"],
};

/** Fields the ERP modules add to the studio's own records (merged into entities.ts's definitions). */
export const ERP_FIELDS: Record<string, FieldDef[]> = {
  piece: [
    { key: "branch_id", label: "Store", type: "ref", ref: "branch", module: "branches", more: true },
    { key: "on_shop", label: "Sell in the online shop", type: "boolean", module: "shop", hint: "Customers can buy it on the website at today's price." },
    { key: "purchase_id", label: "Bought on", type: "ref", ref: "purchase", hidden: true, module: "purchases" },
  ],
  customer: [
    { key: "offers_ok", label: "Happy to get offers on WhatsApp", type: "boolean", module: "marketing", hint: "Campaigns only go to customers who said yes." },
    { key: "points", label: "Loyalty points", type: "number", readOnly: true, module: "marketing" },
  ],
  order: [{ key: "branch_id", label: "Store", type: "ref", ref: "branch", module: "branches", more: true }],
  repair: [{ key: "branch_id", label: "Store", type: "ref", ref: "branch", module: "branches", more: true }],
  sale: [{ key: "branch_id", label: "Store", type: "ref", ref: "branch", readOnly: true, module: "branches" }],
};
