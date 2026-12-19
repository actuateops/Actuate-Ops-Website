// Jewellery OS's own kinds of record: customers and design enquiries, the
// day's rates, the catalogue (with cost prices kept apart, for the owner and
// accounts only), custom orders with their stages and design approval,
// repairs, craftsmen and their job work, old gold exchanges, savings plans,
// consultations and the jewellery lines of each bill. Invoices and payments
// are shared (shared/entities/common.ts).
//
// Weights are whole milligrams (10.250 g is 10250), rates are paise a gram
// and money is whole paise.

import { opts, type EntityDef, type FieldDef, type Option } from "../../schema.ts";
import { LANGUAGES, PAY_MODES } from "../../entities/common.ts";
import { PURITIES } from "./pricing.ts";

export const PURITY_OPTIONS: Option[] = PURITIES.map((p) => ({ value: p.key, label: p.label }));

export const CATEGORIES = opts(["necklace", "Necklace"], ["earrings", "Earrings"], ["ring", "Ring"], ["bangle", "Bangle"], ["bracelet", "Bracelet"], ["chain", "Chain"], ["pendant", "Pendant"], ["mangalsutra", "Mangalsutra"], ["nose_pin", "Nose pin"], ["silver", "Silver"], ["other", "Other"]);
/** Categories as the website lists them. */
export const CATEGORY_PLURAL: Record<string, string> = { necklace: "Necklaces", earrings: "Earrings", ring: "Rings", bangle: "Bangles", bracelet: "Bracelets", chain: "Chains", pendant: "Pendants", mangalsutra: "Mangalsutras", nose_pin: "Nose pins", silver: "Silver", other: "Other pieces" };

/** The kind of work, which sets the making range: plain gold 8 to 12%, the studio's designs 12 to 18%, polki and temple 18 to 22%. */
export const STYLES = opts(["plain", "Plain gold"], ["studio", "Studio design"], ["polki", "Polki and temple"]);
export const MAKING_KINDS = opts(["default", "The category's usual making"], ["percent", "A percentage of the metal value"], ["per_gram", "An amount a gram"], ["flat", "One amount for the piece"]);
export const STONE_TYPES = opts(["diamond", "Diamond"], ["polki", "Polki"], ["kundan", "Kundan"], ["ruby", "Ruby"], ["emerald", "Emerald"], ["sapphire", "Sapphire"], ["pearl", "Pearl"], ["cz", "CZ"], ["other", "Other"]);
export const LOCATIONS = opts(["showcase", "Showcase"], ["locker", "Locker"], ["craftsman", "With a craftsman"], ["approval", "With a customer on approval"]);
export const PIECE_STATUSES = opts(["in_stock", "In stock", "good"], ["reserved", "Reserved", "warn"], ["sold", "Sold", "neutral"]);
export const OCCASION_TAGS = opts(["bridal", "Bridal"], ["engagement", "Engagement"], ["festive", "Festive"], ["daily", "Daily wear"], ["gift", "Gift"], ["kids", "Kids"]);
export const SOURCES = opts(["walk_in", "Walk-in"], ["whatsapp", "WhatsApp"], ["website", "Website"], ["instagram", "Instagram"], ["referral", "Referral"], ["phone", "Phone"], ["other", "Other"]);

/** A custom order's stages, in order. "Customer approval" is the customer's own step, done on their approval link. */
export const ORDER_STAGES = opts(["brief", "Brief"], ["sketch", "Sketch"], ["cad", "CAD design"], ["approval", "Customer approval"], ["casting", "Casting"], ["setting", "Stone setting"], ["hallmarking", "Hallmarking"], ["polishing", "Polishing and final check"], ["ready", "Ready"], ["delivered", "Delivered"]);
export const STAGE_KEYS = ORDER_STAGES.map((s) => s.value);
export const ORDER_STATUSES = opts(["active", "In progress", "info"], ["on_hold", "On hold", "warn"], ["ready", "Ready to collect", "good"], ["delivered", "Delivered", "neutral"], ["cancelled", "Cancelled", "bad"]);
export const ORDER_KINDS = opts(["new_design", "New design"], ["remake", "Remake of old jewellery"], ["copy", "Copy of a photo"]);
export const APPROVALS = opts(["none", "Not sent yet", "neutral"], ["waiting", "Waiting for the customer", "warn"], ["approved", "Approved", "good"], ["changes", "Changes asked for", "bad"]);

export const REPAIR_WORK = opts(["resizing", "Resizing"], ["polishing", "Polishing"], ["rhodium", "Rhodium plating"], ["soldering", "Soldering"], ["stone", "Stone replacement"], ["clasp", "Clasp or hook"], ["other", "Other"]);
export const REPAIR_STATUSES = opts(["received", "Received", "info"], ["with_craftsman", "With a craftsman", "brand"], ["ready", "Ready to collect", "good"], ["delivered", "Delivered", "neutral"], ["cancelled", "Cancelled", "bad"]);

export const SPECIALITIES = opts(["casting", "Casting"], ["setting", "Stone setting"], ["polishing", "Polishing"], ["enamel", "Enamel and meenakari"], ["polki", "Polki and kundan"], ["other", "Other work"]);
export const LABOUR_UNITS = opts(["per_gram", "A gram"], ["per_piece", "A piece"], ["per_stone", "A stone"], ["flat", "One charge"]);
export const JOB_STATUSES = opts(["issued", "With the craftsman", "warn"], ["received", "Back, labour to pay", "info"], ["settled", "Settled", "good"], ["cancelled", "Cancelled", "neutral"]);

export const TEST_METHODS = opts(["karat_meter", "Karat meter (XRF)"], ["touchstone", "Touchstone"], ["acid", "Acid test"]);
export const OLD_GOLD_STATUSES = opts(["valued", "Valued", "info"], ["part_used", "Partly used", "warn"], ["used", "Used", "good"], ["cancelled", "Cancelled", "neutral"]);
export const PLAN_STATUSES = opts(["active", "Paying", "info"], ["matured", "Matured", "good"], ["redeemed", "Redeemed", "neutral"], ["closed", "Closed early", "bad"]);
export const CONSULT_MODES = opts(["studio", "In the studio"], ["video", "Video call"]);
export const CONSULT_STATUSES = opts(["booked", "Booked", "info"], ["done", "Done", "good"], ["no_show", "Didn't come", "warn"], ["cancelled", "Cancelled", "neutral"]);
export const ENQUIRY_KINDS = opts(["design", "New design"], ["copy", "Copy of a photo"], ["remake", "Remake old jewellery"], ["old_gold", "Old gold exchange"], ["piece", "A piece in the catalogue"], ["other", "Other"]);
export const ENQUIRY_STATUSES = opts(["new", "New", "info"], ["talking", "Talking", "brand"], ["consultation", "Consultation booked", "warn"], ["ordered", "Ordered", "good"], ["closed", "Closed", "neutral"]);
export const SALE_SOURCES = opts(["piece", "From stock"], ["order", "Custom order"], ["repair", "Repair"], ["custom", "Other jewellery"]);
/** Payments here can also be old gold and savings plans (Billing shows these as ways of paying). */
export const JEWELLERY_PAY_MODES: Option[] = [...PAY_MODES, { value: "old_gold", label: "Old gold" }, { value: "plan", label: "Savings plan" }, { value: "points", label: "Loyalty points" }];

const mg = (key: string, label: string, o: Partial<FieldDef> = {}): FieldDef => ({ key, label: `${label} (mg)`, type: "number", min: 0, max: 10_000_000, hint: "In milligrams: 10.250 g is 10250.", ...o });

const stoneRow: FieldDef[] = [
  { key: "type", label: "Stone", type: "select", options: STONE_TYPES, required: true },
  { key: "count", label: "Count", type: "number", min: 0, max: 10_000, default: 1 },
  { key: "carat", label: "Carats", type: "number", min: 0, max: 1000 },
  { key: "weight", label: "Weight (mg)", type: "number", min: 0, max: 1_000_000 },
  { key: "value", label: "Value", type: "money" },
  { key: "note", label: "Note", type: "text", max: 80 },
];

const making: FieldDef[] = [
  { key: "making_kind", label: "Making charges", type: "select", options: MAKING_KINDS, default: "default" },
  { key: "making_pct", label: "Making %", type: "percent", hint: "For a percentage of the metal value." },
  { key: "making_amount", label: "Making amount", type: "money", hint: "A gram, or for the whole piece." },
  { key: "wastage", label: "Wastage %", type: "percent", more: true, hint: "Charged on the weight, at the same rate. Leave empty for the studio's usual." },
];

const customer: EntityDef = {
  name: "customer",
  module: "customers",
  label: "Customer",
  plural: "Customers",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true },
    { key: "email", label: "Email", type: "email" },
    { key: "pan", label: "PAN", type: "text", max: 10, list: true, hint: "Needed on bills above ₹2 lakh." },
    { key: "form60", label: "Form 60 on file (no PAN)", type: "boolean", more: true },
    { key: "ring_size", label: "Ring size", type: "text", max: 20, list: true, placeholder: "14" },
    { key: "preferences", label: "What they like", type: "textarea", placeholder: "Yellow gold, antique finish, no diamonds" },
    {
      key: "occasions",
      label: "Occasions",
      type: "items",
      columns: [
        { key: "what", label: "Occasion", type: "select", options: opts(["birthday", "Birthday"], ["anniversary", "Anniversary"], ["other", "Other"]), required: true },
        { key: "date", label: "Date", type: "date", required: true },
        { key: "who", label: "Whose", type: "text", max: 60, placeholder: "Theirs, or a daughter's" },
        { key: "sent", label: "Last greeted", type: "text", max: 10 },
      ],
      wide: true,
    },
    { key: "greetings", label: "Send birthday and anniversary greetings on WhatsApp", type: "boolean", hint: "Only when they've said yes." },
    { key: "language", label: "Language", type: "select", options: LANGUAGES, default: "en", more: true },
    { key: "address", label: "Address", type: "textarea", more: true },
    { key: "source", label: "Came from", type: "select", options: SOURCES, default: "walk_in", more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
  ],
};

const enquiry: EntityDef = {
  name: "enquiry",
  module: "customers",
  label: "Design enquiry",
  plural: "Design enquiries",
  titleKey: "name",
  sort: "-updated",
  promote: { parent: "customer_id", day: "needed_by", amount: "budget" },
  statuses: ENQUIRY_STATUSES,
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true },
    { key: "customer_id", label: "Customer", type: "ref", ref: "customer", hidden: true },
    { key: "kind", label: "About", type: "select", options: ENQUIRY_KINDS, default: "design", list: true },
    { key: "message", label: "Their message", type: "textarea", wide: true },
    { key: "brief", label: "Brief", type: "textarea", wide: true },
    { key: "category", label: "Piece", type: "select", options: CATEGORIES },
    { key: "purity", label: "Metal", type: "select", options: PURITY_OPTIONS },
    { key: "budget", label: "Budget", type: "money", list: true },
    { key: "needed_by", label: "Needed by", type: "date", list: true },
    { key: "occasion", label: "Occasion", type: "text", max: 80 },
    { key: "photos", label: "Photos", type: "json", hidden: true },
    { key: "source", label: "Came from", type: "select", options: SOURCES, default: "whatsapp" },
    { key: "consultation_id", label: "Consultation", type: "ref", ref: "consultation", hidden: true },
    { key: "order_id", label: "Order", type: "ref", ref: "order", hidden: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: ENQUIRY_STATUSES, default: "new", list: true },
  ],
};

const rateField = (key: string, label: string): FieldDef => ({ key, label: `${label}, a gram`, type: "money", list: true });

const rate: EntityDef = {
  name: "rate",
  module: "rates",
  label: "Day's rates",
  plural: "Rates",
  titleKey: "date",
  sort: "-day",
  promote: { day: "date" },
  fields: [
    { key: "date", label: "Date", type: "date", required: true, list: true },
    rateField("k24", "24K gold"),
    rateField("k22", "22K gold"),
    rateField("k18", "18K gold"),
    rateField("k14", "14K gold"),
    rateField("silver", "Silver"),
    rateField("platinum", "Platinum"),
    { key: "note", label: "Note", type: "text", max: 200 },
    { key: "set_by", label: "Set by", type: "user", readOnly: true },
    { key: "set_at", label: "Set at", type: "text", readOnly: true },
  ],
};

const piece: EntityDef = {
  name: "piece",
  module: "catalogue",
  label: "Piece",
  plural: "Catalogue",
  titleKey: "name",
  sort: "-updated",
  number: { key: "tag", prefix: "TAG" },
  promote: { ref: "reserved_for", day: "sold_on" },
  statuses: PIECE_STATUSES,
  fields: [
    { key: "tag", label: "Tag", type: "text", max: 30, list: true, search: true, hint: "Leave empty for the next tag number." },
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "category", label: "Category", type: "select", options: CATEGORIES, required: true, list: true },
    { key: "style", label: "Work", type: "select", options: STYLES, default: "studio" },
    { key: "purity", label: "Metal", type: "select", options: PURITY_OPTIONS, required: true, list: true },
    mg("gross", "Gross weight", { required: true, min: 1, list: true }),
    mg("stone_weight", "Stone weight", { hint: "Leave empty to work it out from the stones." }),
    mg("net", "Net weight", { list: true, hint: "Leave empty for gross less stones." }),
    ...making,
    { key: "stones", label: "Stones", type: "items", columns: stoneRow, wide: true },
    { key: "hallmarked", label: "Hallmarked", type: "boolean", default: true },
    { key: "huid", label: "HUID", type: "text", max: 6, search: true, hint: "The six-character hallmark code." },
    { key: "certificate", label: "Certificate", type: "text", max: 60, more: true, placeholder: "IGI or GIA number" },
    { key: "occasions", label: "Good for", type: "multiselect", options: OCCASION_TAGS },
    { key: "description", label: "Description", type: "textarea", wide: true },
    { key: "location", label: "Where it is", type: "select", options: LOCATIONS, default: "showcase", list: true },
    { key: "location_note", label: "Where exactly", type: "text", max: 120, placeholder: "Showcase 2, or who has it" },
    { key: "on_site", label: "Show on the website", type: "boolean", default: true },
    { key: "featured", label: "Highlight on the website", type: "boolean" },
    { key: "photo", label: "Main photo", type: "text", hidden: true },
    { key: "reserved_for", label: "Reserved for", type: "ref", ref: "customer", more: true },
    { key: "reserved_name", label: "Reserved for", type: "text", readOnly: true },
    { key: "sold_on", label: "Sold on", type: "date", readOnly: true },
    { key: "invoice_id", label: "Bill", type: "ref", ref: "invoice", hidden: true },
    { key: "status", label: "Status", type: "select", options: PIECE_STATUSES, default: "in_stock", list: true },
  ],
};

/** A piece's cost price, apart from the piece so only the owner and accounts see it. */
const cost: EntityDef = {
  name: "cost",
  module: "costs",
  label: "Cost price",
  plural: "Cost prices",
  titleKey: "tag",
  sort: "-updated",
  promote: { parent: "piece_id", day: "date", amount: "amount" },
  fields: [
    { key: "piece_id", label: "Piece", type: "ref", ref: "piece", required: true },
    { key: "tag", label: "Tag", type: "text", readOnly: true, list: true },
    { key: "amount", label: "Cost price", type: "money", required: true, list: true },
    { key: "supplier", label: "Made by or bought from", type: "text", max: 120, list: true },
    { key: "date", label: "Date", type: "date" },
    { key: "notes", label: "Notes", type: "text", max: 300 },
  ],
};

const order: EntityDef = {
  name: "order",
  module: "orders",
  label: "Custom order",
  plural: "Custom orders",
  titleKey: "title",
  sort: "day",
  number: { key: "number", prefix: "ORD" },
  promote: { parent: "customer_id", ref: "designer", day: "due" },
  statuses: ORDER_STATUSES,
  fields: [
    { key: "number", label: "Order", type: "text", readOnly: true, list: true, search: true },
    { key: "customer_id", label: "Customer", type: "ref", ref: "customer", required: true },
    { key: "customer_name", label: "Customer", type: "text", readOnly: true, list: true, search: true },
    { key: "title", label: "What it is", type: "text", required: true, list: true, search: true, placeholder: "Bridal set" },
    { key: "kind", label: "Kind", type: "select", options: ORDER_KINDS, default: "new_design", list: true },
    { key: "category", label: "Category", type: "select", options: CATEGORIES },
    { key: "style", label: "Work", type: "select", options: STYLES, default: "studio" },
    { key: "brief", label: "Brief", type: "textarea", wide: true },
    { key: "purity", label: "Metal", type: "select", options: PURITY_OPTIONS, required: true, list: true },
    mg("weight_min", "Weight from"),
    mg("weight_max", "Weight to"),
    ...making,
    { key: "stones", label: "Stones", type: "items", columns: stoneRow, wide: true },
    { key: "hallmark_pieces", label: "Pieces to hallmark", type: "number", min: 0, max: 50, default: 1 },
    { key: "own_metal", label: "Made from the customer's own metal (job work)", type: "boolean", more: true },
    mg("own_metal_weight", "Their metal", { more: true }),
    { key: "budget", label: "Budget", type: "money" },
    { key: "occasion", label: "Occasion", type: "text", max: 80 },
    { key: "needed_by", label: "Needed by", type: "date" },
    { key: "due", label: "Due", type: "date", list: true },
    { key: "stage", label: "Stage", type: "select", options: ORDER_STAGES, default: "brief", list: true },
    { key: "stage_dates", label: "Stage dates", type: "json", hidden: true },
    { key: "design", label: "Design for approval", type: "json", hidden: true },
    { key: "approval", label: "Design approval", type: "select", options: APPROVALS, default: "none", readOnly: true },
    { key: "approved_name", label: "Approved by", type: "text", readOnly: true },
    { key: "approved_at", label: "Approved at", type: "text", readOnly: true },
    { key: "change_note", label: "Changes asked for", type: "textarea", readOnly: true },
    { key: "rate_locked", label: "Locked rate, a gram", type: "money", readOnly: true },
    { key: "rate_locked_on", label: "Rate locked on", type: "date", readOnly: true },
    { key: "advance_pct", label: "Advance %", type: "percent", default: 30 },
    { key: "advance", label: "Advance asked for", type: "money" },
    { key: "invoice_id", label: "Bill", type: "ref", ref: "invoice", hidden: true },
    { key: "designer", label: "Designer", type: "user" },
    { key: "craftsman", label: "Craftsman", type: "user" },
    { key: "enquiry_id", label: "Enquiry", type: "ref", ref: "enquiry", hidden: true },
    { key: "consultation_id", label: "Consultation", type: "ref", ref: "consultation", hidden: true },
    { key: "ready_told", label: "Told it's ready", type: "text", hidden: true },
    mg("final_weight", "Final weight", { readOnly: true }),
    { key: "delivered_on", label: "Delivered on", type: "date", readOnly: true },
    { key: "notes", label: "Notes", type: "textarea", more: true, wide: true },
    { key: "status", label: "Status", type: "select", options: ORDER_STATUSES, default: "active", list: true },
  ],
};

const repair: EntityDef = {
  name: "repair",
  module: "repairs",
  label: "Repair",
  plural: "Repairs",
  titleKey: "item",
  sort: "day",
  number: { key: "number", prefix: "REP" },
  promote: { parent: "customer_id", ref: "craftsman_id", day: "ready_by", amount: "quote" },
  statuses: REPAIR_STATUSES,
  fields: [
    { key: "number", label: "Job card", type: "text", readOnly: true, list: true, search: true },
    { key: "customer_id", label: "Customer", type: "ref", ref: "customer", required: true },
    { key: "customer_name", label: "Customer", type: "text", readOnly: true, list: true, search: true },
    { key: "item", label: "Item", type: "text", required: true, list: true, search: true, placeholder: "Gold ring with a ruby" },
    { key: "purity", label: "Metal", type: "select", options: PURITY_OPTIONS },
    mg("weight_in", "Weight in", { list: true }),
    mg("weight_out", "Weight out"),
    { key: "work", label: "Work", type: "multiselect", options: REPAIR_WORK, list: true },
    { key: "details", label: "What to do", type: "textarea", wide: true },
    { key: "size_from", label: "Size now", type: "text", max: 10 },
    { key: "size_to", label: "Size wanted", type: "text", max: 10 },
    { key: "quote", label: "Price quoted", type: "money", list: true },
    { key: "quote_ok", label: "Customer agreed the price", type: "boolean" },
    { key: "received", label: "Received", type: "date" },
    { key: "ready_by", label: "Ready by", type: "date", list: true },
    { key: "craftsman_id", label: "Craftsman", type: "ref", ref: "craftsman" },
    { key: "assigned", label: "In-house", type: "user" },
    { key: "ready_told", label: "Told it's ready", type: "text", hidden: true },
    { key: "delivered_on", label: "Delivered on", type: "date", readOnly: true },
    { key: "invoice_id", label: "Bill", type: "ref", ref: "invoice", hidden: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: REPAIR_STATUSES, default: "received", list: true },
  ],
};

const craftsman: EntityDef = {
  name: "craftsman",
  module: "craftsmen",
  label: "Craftsman",
  plural: "Craftsmen",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true, placeholder: "Venkat Rao Casting Works" },
    { key: "contact", label: "Contact person", type: "text", max: 80 },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true },
    { key: "speciality", label: "Speciality", type: "multiselect", options: SPECIALITIES, list: true },
    {
      key: "rates",
      label: "Labour rates",
      type: "items",
      columns: [
        { key: "work", label: "Work", type: "text", required: true, max: 80 },
        { key: "unit", label: "For", type: "select", options: LABOUR_UNITS, default: "per_gram" },
        { key: "rate", label: "Rate", type: "money", required: true },
      ],
      wide: true,
    },
    { key: "wastage", label: "Wastage allowed %", type: "percent", default: 1 },
    { key: "address", label: "Address", type: "textarea", more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "active", label: "Working with them", type: "boolean", default: true },
  ],
};

const job: EntityDef = {
  name: "job",
  module: "craftsmen",
  label: "Job work",
  plural: "Job work",
  titleKey: "description",
  sort: "day",
  number: { key: "number", prefix: "JW" },
  promote: { parent: "craftsman_id", ref: "order_id", day: "due" },
  statuses: JOB_STATUSES,
  fields: [
    { key: "number", label: "Job", type: "text", readOnly: true, list: true },
    { key: "craftsman_id", label: "Craftsman", type: "ref", ref: "craftsman", required: true },
    { key: "craftsman_name", label: "Craftsman", type: "text", readOnly: true, list: true, search: true },
    { key: "work", label: "Work", type: "select", options: SPECIALITIES, required: true, list: true },
    { key: "description", label: "What", type: "text", required: true, list: true, search: true },
    { key: "order_id", label: "Order", type: "ref", ref: "order" },
    { key: "repair_id", label: "Repair", type: "ref", ref: "repair" },
    { key: "purity", label: "Metal", type: "select", options: PURITY_OPTIONS, required: true, list: true },
    mg("metal_issued", "Metal issued", { required: true, list: true }),
    { key: "stones", label: "Stones issued", type: "items", columns: stoneRow, wide: true },
    { key: "issued", label: "Issued on", type: "date" },
    { key: "due", label: "Due back", type: "date", list: true },
    { key: "wastage", label: "Wastage allowed %", type: "percent" },
    { key: "received_on", label: "Received on", type: "date", readOnly: true },
    mg("received_weight", "Finished weight", { readOnly: true }),
    mg("stones_set", "Stones in the finished piece", { readOnly: true }),
    mg("metal_returned", "Metal returned", { readOnly: true }),
    { key: "labour", label: "Labour", type: "money" },
    { key: "labour_paid_on", label: "Labour paid on", type: "date", readOnly: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: JOB_STATUSES, default: "issued", list: true },
  ],
};

const oldgold: EntityDef = {
  name: "oldgold",
  module: "oldgold",
  label: "Old gold exchange",
  plural: "Old gold",
  titleKey: "customer_name",
  sort: "-day",
  number: { key: "number", prefix: "OG" },
  promote: { parent: "customer_id", day: "date", amount: "value" },
  statuses: OLD_GOLD_STATUSES,
  fields: [
    { key: "number", label: "Number", type: "text", readOnly: true, list: true },
    { key: "customer_id", label: "Customer", type: "ref", ref: "customer", required: true },
    { key: "customer_name", label: "Customer", type: "text", readOnly: true, list: true, search: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    {
      key: "items",
      label: "Items",
      type: "items",
      columns: [
        { key: "desc", label: "Item", type: "text", max: 80, placeholder: "Two old bangles" },
        { key: "gross", label: "Gross (mg)", type: "number", required: true, min: 1, max: 10_000_000 },
        { key: "less", label: "Less for stones and dirt (mg)", type: "number", min: 0, max: 10_000_000 },
        { key: "purity", label: "Tests at", type: "select", options: PURITY_OPTIONS, required: true },
        { key: "fineness", label: "Reading (parts per 1000)", type: "number", min: 1, max: 999 },
      ],
      wide: true,
    },
    { key: "method", label: "Tested by", type: "select", options: TEST_METHODS, default: "karat_meter" },
    { key: "deduction", label: "Melting deduction %", type: "percent", default: 2 },
    { key: "rates", label: "Rates used", type: "json", hidden: true },
    mg("gross", "Gross", { readOnly: true }),
    mg("net", "Net", { readOnly: true, list: true }),
    mg("fine", "Fine gold", { readOnly: true }),
    { key: "value", label: "Value", type: "money", readOnly: true, list: true },
    { key: "used", label: "Used so far", type: "money", readOnly: true },
    { key: "invoice_id", label: "Bill", type: "ref", ref: "invoice", hidden: true },
    { key: "order_id", label: "Order", type: "ref", ref: "order" },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: OLD_GOLD_STATUSES, default: "valued", list: true },
  ],
};

const plan: EntityDef = {
  name: "plan",
  module: "plans",
  label: "Savings plan",
  plural: "Savings plans",
  titleKey: "customer_name",
  sort: "day",
  number: { key: "number", prefix: "SP" },
  promote: { parent: "customer_id", day: "maturity", amount: "monthly" },
  statuses: PLAN_STATUSES,
  fields: [
    { key: "number", label: "Plan", type: "text", readOnly: true, list: true },
    { key: "customer_id", label: "Customer", type: "ref", ref: "customer", required: true },
    { key: "customer_name", label: "Customer", type: "text", readOnly: true, list: true, search: true },
    { key: "scheme", label: "Plan name", type: "text", max: 60, default: "11 + 1", list: true },
    { key: "monthly", label: "Each month", type: "money", required: true, min: 100, list: true },
    { key: "months", label: "Months", type: "number", required: true, min: 1, max: 60, default: 11 },
    { key: "bonus", label: "The studio's bonus", type: "money", hint: "Added when every instalment is paid." },
    { key: "start", label: "First instalment", type: "date", required: true },
    { key: "maturity", label: "Matures on", type: "date", readOnly: true, list: true },
    {
      key: "instalments",
      label: "Instalments",
      type: "items",
      columns: [
        { key: "n", label: "No.", type: "number", min: 1, max: 60 },
        { key: "due", label: "Due", type: "date" },
        { key: "paid_on", label: "Paid on", type: "date" },
        { key: "amount", label: "Paid", type: "money" },
        { key: "mode", label: "By", type: "select", options: PAY_MODES },
        { key: "reference", label: "Reference", type: "text", max: 60 },
        { key: "reminded", label: "Reminded", type: "text", max: 10 },
      ],
      wide: true,
    },
    { key: "paid", label: "Paid so far", type: "money", readOnly: true, list: true },
    { key: "redeemed_on", label: "Redeemed on", type: "date", readOnly: true },
    { key: "invoice_id", label: "Bill", type: "ref", ref: "invoice", hidden: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: PLAN_STATUSES, default: "active", list: true },
  ],
};

const consultation: EntityDef = {
  name: "consultation",
  module: "consultations",
  label: "Consultation",
  plural: "Consultations",
  titleKey: "name",
  sort: "start",
  promote: { parent: "customer_id", ref: "host", start: "start", end: "end", day: "start" },
  statuses: CONSULT_STATUSES,
  fields: [
    { key: "customer_id", label: "Customer", type: "ref", ref: "customer" },
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true },
    { key: "start", label: "When", type: "datetime", required: true, list: true },
    { key: "end", label: "Until", type: "datetime" },
    { key: "mode", label: "Where", type: "select", options: CONSULT_MODES, default: "studio", list: true },
    { key: "host", label: "With", type: "user", list: true },
    { key: "topic", label: "About", type: "text", max: 120, list: true, placeholder: "Bridal set" },
    { key: "brief", label: "Brief", type: "textarea", wide: true },
    { key: "video_link", label: "Video call link", type: "text", max: 300 },
    { key: "source", label: "Booked from", type: "select", options: SOURCES, default: "phone" },
    { key: "enquiry_id", label: "Enquiry", type: "ref", ref: "enquiry", hidden: true },
    { key: "order_id", label: "Order", type: "ref", ref: "order", hidden: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: CONSULT_STATUSES, default: "booked", list: true },
  ],
};

/** One piece of jewellery on a bill, with its breakdown: what the reports count. Made from bills, never by hand. */
const sale: EntityDef = {
  name: "sale",
  module: "billing",
  label: "Jewellery sold",
  plural: "Jewellery sold",
  titleKey: "desc",
  sort: "-day",
  promote: { parent: "invoice_id", ref: "customer_id", day: "date", amount: "value" },
  fields: [
    { key: "invoice_id", label: "Bill", type: "ref", ref: "invoice", readOnly: true },
    { key: "date", label: "Date", type: "date", readOnly: true, list: true },
    { key: "customer_id", label: "Customer", type: "ref", ref: "customer", readOnly: true },
    { key: "customer_name", label: "Customer", type: "text", readOnly: true, list: true, search: true },
    { key: "source", label: "From", type: "select", options: SALE_SOURCES, readOnly: true, list: true },
    { key: "piece_id", label: "Piece", type: "ref", ref: "piece", readOnly: true },
    { key: "order_id", label: "Order", type: "ref", ref: "order", readOnly: true },
    { key: "repair_id", label: "Repair", type: "ref", ref: "repair", readOnly: true },
    { key: "desc", label: "Item", type: "text", readOnly: true, list: true, search: true },
    { key: "category", label: "Category", type: "select", options: CATEGORIES, readOnly: true, list: true },
    { key: "purity", label: "Metal", type: "select", options: PURITY_OPTIONS, readOnly: true, list: true },
    mg("net", "Net weight", { readOnly: true, list: true }),
    { key: "rate", label: "Rate, a gram", type: "money", readOnly: true },
    { key: "metal", label: "Metal value", type: "money", readOnly: true },
    { key: "wastage", label: "Wastage", type: "money", readOnly: true },
    { key: "making", label: "Making", type: "money", readOnly: true },
    { key: "stones", label: "Stones", type: "money", readOnly: true },
    { key: "hallmark", label: "Hallmarking", type: "money", readOnly: true },
    { key: "value", label: "Value before GST", type: "money", readOnly: true, list: true },
    { key: "tax", label: "GST", type: "money", readOnly: true },
    { key: "total", label: "Total", type: "money", readOnly: true },
    { key: "own_metal", label: "Customer's own metal", type: "boolean", readOnly: true },
  ],
};

export const JEWELLERY_ENTITIES: EntityDef[] = [customer, enquiry, rate, piece, cost, order, repair, craftsman, job, oldgold, plan, consultation, sale];

/** Fields only the platform sets: stage dates, the design sent for approval, the locked rate, what's been paid or used. */
export const JEWELLERY_PROTECTED: Record<string, string[]> = {
  order: ["stage_dates", "design", "invoice_id", "ready_told"],
  repair: ["invoice_id", "ready_told"],
  piece: ["invoice_id"],
  oldgold: ["rates", "invoice_id"],
  plan: ["instalments", "invoice_id"],
  enquiry: ["photos"],
};
