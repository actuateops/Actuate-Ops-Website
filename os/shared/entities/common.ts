// Kinds of record every product has: invoices, payments and tasks, plus
// the option lists several products share.

import { invoiceTotals } from "../invoice.ts";
import { opts, type EntityDef, type FieldDef } from "../schema.ts";

export const LANGUAGES = opts(["en", "English"], ["hi", "Hindi"], ["kn", "Kannada"], ["ta", "Tamil"], ["te", "Telugu"], ["ml", "Malayalam"], ["mr", "Marathi"], ["gu", "Gujarati"], ["bn", "Bengali"]);
export const PAY_MODES = opts(["upi", "UPI"], ["cash", "Cash"], ["card", "Card"], ["bank", "Bank transfer"], ["cheque", "Cheque"]);

const invoiceRow: FieldDef[] = [
  { key: "desc", label: "Item", type: "text", required: true, max: 200 },
  { key: "hsn", label: "HSN/SAC", type: "text", max: 12 },
  { key: "qty", label: "Qty", type: "number", required: true, min: 0, default: 1 },
  { key: "rate", label: "Rate", type: "money", required: true },
  { key: "tax", label: "GST %", type: "percent", default: 0 },
];

const sameStateOf = (d: Record<string, unknown>) => d.inter_state !== true;

const invoice: EntityDef = {
  name: "invoice",
  module: "billing",
  label: "Invoice",
  plural: "Invoices",
  titleKey: "party_name",
  sort: "-day",
  promote: { parent: "party_id", ref: "link_id", day: "date" },
  number: { key: "number", prefix: "INV", fy: true },
  amount: (d) => invoiceTotals((d.items as never) ?? [], Number(d.discount) || 0, sameStateOf(d)).total,
  statuses: opts(["draft", "Draft", "neutral"], ["issued", "Issued", "info"], ["part_paid", "Part paid", "warn"], ["paid", "Paid", "good"], ["cancelled", "Cancelled", "bad"]),
  fields: [
    { key: "number", label: "Number", type: "text", readOnly: true, list: true, search: true },
    { key: "party_entity", label: "Billed to (type)", type: "text", hidden: true },
    { key: "party_id", label: "Billed to", type: "ref", hidden: true },
    { key: "party_name", label: "Billed to", type: "text", required: true, list: true, search: true },
    { key: "party_phone", label: "Phone", type: "phone", more: true },
    { key: "party_gstin", label: "Their GSTIN", type: "text", more: true, max: 15 },
    { key: "party_address", label: "Their address", type: "textarea", more: true },
    { key: "link_id", label: "For", type: "ref", hidden: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "due_date", label: "Due by", type: "date" },
    { key: "items", label: "Items", type: "items", columns: invoiceRow, wide: true },
    { key: "discount", label: "Discount", type: "money" },
    { key: "inter_state", label: "Customer is in another state (IGST)", type: "boolean", more: true },
    { key: "notes", label: "Notes on the invoice", type: "textarea", more: true },
    { key: "paid", label: "Paid", type: "money", readOnly: true, list: true },
    { key: "status", label: "Status", type: "select", options: [], default: "draft", list: true },
  ],
};
invoice.fields.find((f) => f.key === "status")!.options = invoice.statuses;

const payment: EntityDef = {
  name: "payment",
  module: "billing",
  label: "Payment",
  plural: "Payments",
  titleKey: "party_name",
  sort: "-day",
  promote: { parent: "invoice_id", ref: "party_id", day: "date", amount: "amount" },
  number: { key: "receipt", prefix: "RCT", fy: true },
  fields: [
    { key: "receipt", label: "Receipt", type: "text", readOnly: true, list: true },
    { key: "invoice_id", label: "Invoice", type: "ref", ref: "invoice", hidden: true },
    { key: "party_id", label: "From", type: "ref", hidden: true },
    { key: "party_name", label: "From", type: "text", list: true, search: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "amount", label: "Amount", type: "money", required: true, min: 1, list: true },
    { key: "mode", label: "Paid by", type: "select", options: PAY_MODES, default: "upi", list: true },
    { key: "reference", label: "Reference (UPI or cheque number)", type: "text", max: 60 },
    { key: "note", label: "Note", type: "text", more: true },
  ],
};

const task: EntityDef = {
  name: "task",
  module: "work",
  label: "Task",
  plural: "Tasks",
  titleKey: "title",
  sort: "day",
  promote: { parent: "parent_id", ref: "assignee", day: "due" },
  statuses: opts(["todo", "To do", "neutral"], ["doing", "In progress", "info"], ["waiting", "Waiting on someone", "warn"], ["review", "For review", "brand"], ["done", "Done", "good"]),
  fields: [
    { key: "title", label: "Task", type: "text", required: true, list: true, search: true, wide: true },
    { key: "parent_entity", label: "For (type)", type: "text", hidden: true },
    { key: "parent_id", label: "For", type: "ref", hidden: true },
    { key: "parent_name", label: "For", type: "text", readOnly: true, list: true },
    { key: "due", label: "Due", type: "date", list: true },
    { key: "assignee", label: "Who", type: "user", list: true },
    { key: "priority", label: "Priority", type: "select", options: opts(["normal", "Normal"], ["high", "High", "bad"], ["low", "Low"]), default: "normal" },
    { key: "status", label: "Status", type: "select", options: [], default: "todo", list: true },
    { key: "details", label: "Details", type: "textarea", wide: true },
    { key: "checklist", label: "Checklist", type: "items", columns: [{ key: "text", label: "Step", type: "text", required: true }, { key: "done", label: "Done", type: "boolean" }], wide: true, more: true },
    { key: "period", label: "Period", type: "text", more: true, max: 20 },
    { key: "minutes", label: "Time spent (minutes)", type: "number", min: 0, more: true },
  ],
};
task.fields.find((f) => f.key === "status")!.options = task.statuses;

/** Every install has these. */
export const PLATFORM_ENTITIES: EntityDef[] = [invoice, payment, task];

/** Fields only the platform sets on them. */
export const PLATFORM_PROTECTED: Record<string, string[]> = {
  invoice: ["status", "paid", "number"],
  payment: ["receipt"],
};
