// Event OS's own kinds of record: customers, enquiries, proposals, events,
// vendors and their bookings and payments, expenses, run sheets, guests and
// the price list. Invoices, payments and tasks are shared
// (shared/entities/common.ts).

import { opts, type EntityDef, type FieldDef } from "../../schema.ts";
import { PAY_MODES } from "../../entities/common.ts";

export const EVENT_TYPES = opts("Wedding", "Engagement", "Reception", "Corporate", "Conference", "Birthday", "Social", "Concert", "Other");

const customer: EntityDef = {
  name: "customer",
  module: "events",
  label: "Customer",
  plural: "Customers",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true },
    { key: "email", label: "Email", type: "email", list: true },
    { key: "company", label: "Company", type: "text", search: true },
    { key: "gstin", label: "GSTIN", type: "text", max: 15, more: true },
    { key: "address", label: "Address", type: "textarea", more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
  ],
};

export const ENQUIRY_STATUSES = opts(["new", "New", "info"], ["contacted", "Talking", "brand"], ["proposal", "Proposal sent", "warn"], ["won", "Won", "good"], ["lost", "Lost", "neutral"]);

const enquiry: EntityDef = {
  name: "enquiry",
  module: "enquiries",
  label: "Enquiry",
  plural: "Enquiries",
  titleKey: "name",
  sort: "-updated",
  promote: { ref: "owner", day: "date", amount: "budget" },
  statuses: ENQUIRY_STATUSES,
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true },
    { key: "email", label: "Email", type: "email" },
    { key: "event_type", label: "Event", type: "select", options: EVENT_TYPES, list: true },
    { key: "date", label: "Event date", type: "date", list: true },
    { key: "city", label: "City", type: "text", list: true, search: true },
    { key: "venue", label: "Venue", type: "text" },
    { key: "guests", label: "Guests", type: "number", min: 0, max: 100000, list: true },
    { key: "budget", label: "Budget", type: "money", list: true },
    { key: "source", label: "Came from", type: "select", options: opts("WhatsApp", "Website", "Instagram", "Referral", "Phone", "Walk-in", "Wedding portal", "Other"), default: "whatsapp" },
    { key: "message", label: "Their message", type: "textarea", wide: true },
    { key: "follow_up", label: "Follow up on", type: "date" },
    { key: "owner", label: "Handled by", type: "user" },
    { key: "lost_reason", label: "Why we lost it", type: "text", more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: ENQUIRY_STATUSES, default: "new", list: true },
  ],
};

const proposalRow: FieldDef[] = [
  { key: "section", label: "Section", type: "text", max: 60 },
  { key: "desc", label: "Item", type: "text", required: true },
  { key: "qty", label: "Qty", type: "number", min: 0, default: 1 },
  { key: "unit", label: "Unit", type: "text", max: 20 },
  { key: "cost", label: "Our cost", type: "money" },
  { key: "price", label: "Price", type: "money", required: true },
];

export function proposalTotals(d: Record<string, unknown>) {
  const items = ((d.items as { qty: number; price: number; cost: number }[]) ?? []).map((i) => ({ qty: Number(i.qty) || 0, price: i.price || 0, cost: i.cost || 0 }));
  const subtotal = items.reduce((s, i) => s + Math.round(i.qty * i.price), 0);
  const cost = items.reduce((s, i) => s + Math.round(i.qty * i.cost), 0);
  const discount = Math.min(Number(d.discount) || 0, subtotal);
  const taxable = subtotal - discount;
  const tax = Math.round((taxable * (Number(d.tax) || 0)) / 100);
  return { subtotal, discount, taxable, tax, total: taxable + tax, cost, margin: taxable - cost };
}

const proposal: EntityDef = {
  name: "proposal",
  module: "proposals",
  label: "Proposal",
  plural: "Proposals",
  titleKey: "title",
  sort: "-updated",
  promote: { parent: "enquiry_id", ref: "event_id", day: "date" },
  number: { key: "number", prefix: "PR", fy: true, byToday: true },
  amount: (d) => proposalTotals(d).total,
  statuses: opts(["draft", "Draft", "neutral"], ["sent", "Sent", "info"], ["accepted", "Accepted", "good"], ["declined", "Declined", "bad"]),
  fields: [
    { key: "number", label: "Number", type: "text", readOnly: true, list: true },
    { key: "enquiry_id", label: "Enquiry", type: "ref", ref: "enquiry" },
    { key: "event_id", label: "Event", type: "ref", ref: "event", hidden: true },
    { key: "customer_name", label: "For", type: "text", required: true, list: true, search: true },
    { key: "title", label: "Title", type: "text", required: true, list: true, search: true },
    { key: "event_type", label: "Event", type: "select", options: EVENT_TYPES },
    { key: "date", label: "Event date", type: "date", list: true },
    { key: "guests", label: "Guests", type: "number", min: 0 },
    { key: "items", label: "What's included", type: "items", columns: proposalRow, wide: true },
    { key: "discount", label: "Discount", type: "money" },
    { key: "tax", label: "GST %", type: "percent", default: 18 },
    { key: "terms", label: "Terms", type: "textarea", wide: true },
    { key: "valid_until", label: "Valid until", type: "date" },
    { key: "accepted_name", label: "Accepted by", type: "text", hidden: true },
    { key: "accepted_at", label: "Accepted at", type: "text", hidden: true },
    { key: "status", label: "Status", type: "select", options: [], default: "draft", list: true },
  ],
};
proposal.fields.find((f) => f.key === "status")!.options = proposal.statuses;

export const EVENT_STATUSES = opts(["planning", "Planning", "info"], ["confirmed", "Confirmed", "brand"], ["live", "Happening now", "warn"], ["completed", "Done", "good"], ["cancelled", "Cancelled", "neutral"]);

const event: EntityDef = {
  name: "event",
  module: "events",
  label: "Event",
  plural: "Events",
  titleKey: "name",
  sort: "day",
  promote: { parent: "customer_id", ref: "owner", day: "start", amount: "budget" },
  statuses: EVENT_STATUSES,
  fields: [
    { key: "name", label: "Event", type: "text", required: true, list: true, search: true },
    { key: "customer_id", label: "Customer", type: "ref", ref: "customer" },
    { key: "customer_name", label: "Customer", type: "text", list: true, search: true },
    { key: "type", label: "Type", type: "select", options: EVENT_TYPES, list: true },
    { key: "start", label: "Starts", type: "date", required: true, list: true },
    { key: "end", label: "Ends", type: "date" },
    { key: "city", label: "City", type: "text", list: true },
    { key: "venue", label: "Main venue", type: "text" },
    { key: "guests", label: "Guests", type: "number", min: 0 },
    { key: "budget", label: "Customer's budget", type: "money" },
    {
      key: "functions",
      label: "Functions",
      type: "items",
      columns: [
        { key: "name", label: "Function", type: "text", required: true },
        { key: "date", label: "Date", type: "date" },
        { key: "start", label: "From", type: "time" },
        { key: "end", label: "To", type: "time" },
        { key: "venue", label: "Venue", type: "text" },
      ],
      wide: true,
    },
    { key: "owner", label: "Lead planner", type: "user" },
    { key: "enquiry_id", label: "Enquiry", type: "ref", hidden: true },
    { key: "notes", label: "Notes", type: "textarea", more: true, wide: true },
    { key: "status", label: "Status", type: "select", options: EVENT_STATUSES, default: "planning", list: true },
  ],
};

const vendor: EntityDef = {
  name: "vendor",
  module: "vendors",
  label: "Vendor",
  plural: "Vendors",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "category", label: "Category", type: "select", options: opts("Venue", "Catering", "Decor", "Photography", "Music and DJ", "Lighting and sound", "Transport", "Hotel", "Makeup", "Invitations", "Entertainment", "Other"), required: true, list: true },
    { key: "contact", label: "Contact person", type: "text" },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true },
    { key: "email", label: "Email", type: "email" },
    { key: "city", label: "City", type: "text", list: true, search: true },
    { key: "rates", label: "Rates", type: "textarea", wide: true },
    { key: "rating", label: "Our rating", type: "select", options: opts(["5", "Excellent"], ["4", "Good"], ["3", "Okay"], ["2", "Poor"]), list: true },
    { key: "gstin", label: "GSTIN", type: "text", max: 15, more: true },
    { key: "upi", label: "UPI ID", type: "text", more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
  ],
};

const booking: EntityDef = {
  name: "booking",
  module: "vendors",
  label: "Vendor booking",
  plural: "Vendor bookings",
  titleKey: "service",
  sort: "day",
  promote: { parent: "event_id", ref: "vendor_id", day: "due_on", amount: "amount" },
  statuses: opts(["enquired", "Asked", "neutral"], ["booked", "Booked", "info"], ["confirmed", "Confirmed", "brand"], ["paid", "Paid in full", "good"], ["cancelled", "Cancelled", "neutral"]),
  fields: [
    { key: "event_id", label: "Event", type: "ref", ref: "event", required: true },
    { key: "vendor_id", label: "Vendor", type: "ref", ref: "vendor", required: true },
    { key: "vendor_name", label: "Vendor", type: "text", readOnly: true, list: true, search: true },
    { key: "service", label: "For", type: "text", required: true, list: true },
    { key: "function_id", label: "Function", type: "text", hidden: true },
    { key: "amount", label: "Agreed amount", type: "money", required: true, list: true },
    { key: "paid", label: "Paid so far", type: "money", readOnly: true, list: true },
    { key: "due_on", label: "Balance due on", type: "date", list: true },
    { key: "notes", label: "Notes", type: "textarea" },
    { key: "status", label: "Status", type: "select", options: [], default: "booked", list: true },
  ],
};
booking.fields.find((f) => f.key === "status")!.options = booking.statuses;

const payout: EntityDef = {
  name: "payout",
  module: "billing",
  label: "Vendor payment",
  plural: "Vendor payments",
  titleKey: "vendor_name",
  sort: "-day",
  promote: { parent: "booking_id", ref: "event_id", day: "date", amount: "amount" },
  fields: [
    { key: "booking_id", label: "Booking", type: "ref", ref: "booking", required: true },
    { key: "event_id", label: "Event", type: "ref", ref: "event", hidden: true },
    { key: "vendor_name", label: "Vendor", type: "text", list: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "amount", label: "Amount", type: "money", required: true, min: 1, list: true },
    { key: "mode", label: "Paid by", type: "select", options: PAY_MODES, default: "upi", list: true },
    { key: "reference", label: "Reference", type: "text" },
  ],
};

const expense: EntityDef = {
  name: "expense",
  module: "billing",
  label: "Expense",
  plural: "Expenses",
  titleKey: "note",
  sort: "-day",
  promote: { parent: "event_id", day: "date", amount: "amount" },
  fields: [
    { key: "event_id", label: "Event", type: "ref", ref: "event" },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "category", label: "Category", type: "select", options: opts("Travel", "Food for staff", "Material", "Printing", "Labour", "Other"), required: true, list: true },
    { key: "amount", label: "Amount", type: "money", required: true, min: 1, list: true },
    { key: "note", label: "What", type: "text", list: true },
  ],
};

const runsheet: EntityDef = {
  name: "runsheet",
  module: "events",
  label: "Run sheet item",
  plural: "Run sheet",
  titleKey: "title",
  sort: "start",
  promote: { parent: "event_id", ref: "vendor_id", start: "at", day: "at" },
  fields: [
    { key: "event_id", label: "Event", type: "ref", ref: "event", required: true },
    { key: "function_id", label: "Function", type: "text" },
    { key: "at", label: "When", type: "datetime", required: true },
    { key: "title", label: "What happens", type: "text", required: true },
    { key: "owner", label: "Who's on it", type: "text" },
    { key: "vendor_id", label: "Vendor", type: "ref", ref: "vendor" },
    { key: "notes", label: "Notes", type: "text" },
    { key: "done", label: "Done", type: "boolean" },
  ],
};

export const RSVP = opts(["invited", "Invited", "neutral"], ["yes", "Coming", "good"], ["maybe", "Maybe", "warn"], ["no", "Not coming", "bad"]);

const guest: EntityDef = {
  name: "guest",
  module: "guests",
  label: "Guest",
  plural: "Guests",
  titleKey: "name",
  sort: "title",
  promote: { parent: "event_id" },
  statuses: RSVP,
  fields: [
    { key: "event_id", label: "Event", type: "ref", ref: "event", required: true },
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true },
    { key: "side", label: "Group", type: "select", options: opts("Bride's side", "Groom's side", "Family", "Friends", "VIP", "Colleagues", "Speaker", "Delegate", "Other"), list: true },
    { key: "pax", label: "People", type: "number", min: 1, max: 50, default: 1, list: true },
    { key: "functions", label: "Invited to", type: "json", hidden: true },
    { key: "room", label: "Room", type: "text", more: true },
    { key: "arrival", label: "Arrives", type: "datetime", more: true },
    { key: "departure", label: "Leaves", type: "datetime", more: true },
    { key: "pickup", label: "Needs a pick-up", type: "boolean", more: true },
    { key: "dietary", label: "Food preference", type: "select", options: opts("Vegetarian", "Non-vegetarian", "Jain", "Vegan", "No onion or garlic"), more: true },
    { key: "notes", label: "Notes", type: "text", more: true },
    { key: "checked_in", label: "Checked in", type: "json", hidden: true },
    { key: "invited_at", label: "Invited", type: "text", hidden: true },
    { key: "nudged_at", label: "Reminded", type: "text", hidden: true },
    { key: "status", label: "RSVP", type: "select", options: RSVP, default: "invited", list: true },
  ],
};

const pkg: EntityDef = {
  name: "package",
  module: "proposals",
  label: "Price list item",
  plural: "Price list",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Item", type: "text", required: true, list: true, search: true },
    { key: "section", label: "Section", type: "select", options: opts("Venue", "Catering", "Decor", "Photography", "Entertainment", "Logistics", "Planning fee", "Other"), required: true, list: true },
    { key: "unit", label: "Unit", type: "text", default: "lot", list: true },
    { key: "cost", label: "Our cost", type: "money", list: true },
    { key: "price", label: "Price", type: "money", required: true, list: true },
    { key: "notes", label: "Notes", type: "text", more: true },
  ],
};

export const EVENTS_ENTITIES: EntityDef[] = [customer, enquiry, proposal, event, vendor, booking, payout, expense, runsheet, guest, pkg];

export const EVENTS_PROTECTED: Record<string, string[]> = {
  proposal: ["accepted_name", "accepted_at", "number"],
  guest: ["checked_in"],
  booking: ["paid"],
};
