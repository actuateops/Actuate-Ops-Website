// Dental OS's own kinds of record: the dental chart, treatment plans,
// clinical notes, lab orders and stock. Patients, dentists, chairs,
// treatments, appointments, prescriptions and consent forms come from the
// clinic core (shared/clinic/entities.ts).

import { invoiceTotals } from "../../invoice.ts";
import { opts, type EntityDef } from "../../schema.ts";

export const TOOTH_CONDITIONS = opts(
  ["caries", "Decay", "bad"],
  ["filled", "Filling", "info"],
  ["crown", "Crown", "warn"],
  ["rct", "Root canal", "brand"],
  ["missing", "Missing", "neutral"],
  ["implant", "Implant", "good"],
  ["fracture", "Fracture", "bad"],
  ["mobility", "Loose", "warn"],
  ["impacted", "Impacted", "warn"],
  ["sensitivity", "Sensitive", "info"],
  ["other", "Other", "neutral"],
);

const chartEntry: EntityDef = {
  name: "chart",
  module: "clinical",
  label: "Chart entry",
  plural: "Dental chart",
  titleKey: "tooth",
  sort: "-day",
  promote: { parent: "patient_id", ref: "provider_id", day: "date" },
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "tooth", label: "Tooth", type: "text", required: true, max: 3 },
    { key: "surfaces", label: "Surfaces", type: "multiselect", options: opts(["M", "Mesial"], ["O", "Occlusal"], ["D", "Distal"], ["B", "Buccal"], ["L", "Lingual"]) },
    { key: "kind", label: "Type", type: "select", options: opts(["finding", "Found", "warn"], ["planned", "Planned", "info"], ["done", "Done", "good"]), default: "finding" },
    { key: "condition", label: "Condition or treatment", type: "select", options: TOOTH_CONDITIONS, required: true },
    { key: "note", label: "Note", type: "text" },
    { key: "date", label: "Date", type: "date", required: true },
    { key: "provider_id", label: "Dentist", type: "ref", ref: "provider" },
  ],
};

const plan: EntityDef = {
  name: "plan",
  module: "clinical",
  label: "Treatment plan",
  plural: "Treatment plans",
  titleKey: "title",
  sort: "-updated",
  promote: { parent: "patient_id", day: "date" },
  amount: (d) => invoiceTotals(((d.items as { price: number }[]) ?? []).map((i) => ({ desc: "", qty: 1, rate: i.price || 0 })), Number(d.discount) || 0).total,
  statuses: opts(["proposed", "Proposed", "info"], ["accepted", "Accepted", "brand"], ["in_progress", "In progress", "warn"], ["done", "Completed", "good"], ["declined", "Declined", "neutral"]),
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "title", label: "Plan", type: "text", required: true, default: "Treatment plan" },
    { key: "date", label: "Date", type: "date", required: true },
    {
      key: "items",
      label: "Treatments",
      type: "items",
      columns: [
        { key: "tooth", label: "Tooth", type: "text", max: 24 },
        { key: "treatment_id", label: "Treatment", type: "ref", ref: "treatment" },
        { key: "desc", label: "Treatment", type: "text", required: true },
        { key: "price", label: "Price", type: "money", required: true },
        { key: "visit", label: "Visit", type: "number", min: 1, max: 20, default: 1 },
        { key: "status", label: "Status", type: "select", options: opts(["planned", "Planned"], ["done", "Done"]), default: "planned" },
        { key: "invoice_id", label: "Billed on", type: "text", hidden: true, max: 64 },
      ],
      wide: true,
    },
    { key: "discount", label: "Discount", type: "money" },
    { key: "notes", label: "Notes for the patient", type: "textarea" },
    { key: "status", label: "Status", type: "select", options: [], default: "proposed" },
  ],
};
plan.fields.find((f) => f.key === "status")!.options = plan.statuses;

const visit: EntityDef = {
  name: "visit",
  module: "clinical",
  label: "Clinical note",
  plural: "Clinical notes",
  titleKey: "complaint",
  sort: "-day",
  promote: { parent: "patient_id", ref: "provider_id", day: "date" },
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "provider_id", label: "Dentist", type: "ref", ref: "provider" },
    { key: "appointment_id", label: "Appointment", type: "ref", hidden: true },
    { key: "date", label: "Date", type: "date", required: true },
    { key: "complaint", label: "Chief complaint", type: "text", required: true, wide: true },
    { key: "findings", label: "Findings", type: "textarea", wide: true },
    { key: "procedures", label: "Done today", type: "items", columns: [{ key: "tooth", label: "Tooth", type: "text", max: 12 }, { key: "desc", label: "Procedure", type: "text", required: true }], wide: true },
    { key: "notes", label: "Notes", type: "textarea", wide: true },
    { key: "next", label: "Next visit", type: "text" },
  ],
};

const labOrder: EntityDef = {
  name: "lab_order",
  module: "lab",
  label: "Lab order",
  plural: "Lab orders",
  titleKey: "work",
  sort: "day",
  promote: { parent: "patient_id", day: "due_on", amount: "cost" },
  statuses: opts(["sent", "Sent", "info"], ["received", "Received", "brand"], ["fitted", "Fitted", "good"], ["redo", "Redo", "bad"]),
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "patient_name", label: "Patient", type: "text", readOnly: true, list: true, search: true },
    { key: "work", label: "Work", type: "select", options: opts("Crown", "Bridge", "Denture", "Partial denture", "Aligners", "Night guard", "Veneer", "Implant crown", "Retainer", "Other"), required: true, list: true },
    { key: "material", label: "Material", type: "select", options: opts("Zirconia", "PFM", "E-max", "Metal", "Acrylic", "Flexible", "Other"), list: true },
    { key: "tooth", label: "Teeth", type: "text", max: 40, list: true },
    { key: "shade", label: "Shade", type: "text", max: 12 },
    { key: "lab", label: "Lab", type: "text", required: true, list: true, search: true },
    { key: "sent_on", label: "Sent", type: "date" },
    { key: "due_on", label: "Due back", type: "date", list: true },
    { key: "received_on", label: "Received", type: "date" },
    { key: "cost", label: "Lab charge", type: "money" },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: [], default: "sent", list: true },
  ],
};
labOrder.fields.find((f) => f.key === "status")!.options = labOrder.statuses;

const stockItem: EntityDef = {
  name: "stock_item",
  module: "stock",
  label: "Stock item",
  plural: "Stock",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Item", type: "text", required: true, list: true, search: true },
    { key: "category", label: "Category", type: "select", options: opts("Consumables", "Restorative", "Endodontic", "Impression", "Anaesthetic", "Sterilisation", "Orthodontic", "Medicines", "Other"), list: true },
    { key: "unit", label: "Unit", type: "text", default: "pcs", max: 20 },
    { key: "qty", label: "In stock", type: "number", default: 0, list: true },
    { key: "reorder_at", label: "Reorder when down to", type: "number", default: 0, list: true },
    { key: "supplier", label: "Supplier", type: "text", list: true, search: true },
    { key: "cost", label: "Cost per unit", type: "money", more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
  ],
};

const stockMove: EntityDef = {
  name: "stock_move",
  module: "stock",
  label: "Stock movement",
  plural: "Stock movements",
  titleKey: "reason",
  sort: "-day",
  promote: { parent: "item_id", day: "date" },
  fields: [
    { key: "item_id", label: "Item", type: "ref", ref: "stock_item", required: true },
    { key: "date", label: "Date", type: "date", required: true },
    { key: "qty", label: "Quantity (+ in, − out)", type: "number", required: true },
    { key: "reason", label: "Reason", type: "select", options: opts("Purchase", "Used", "Adjustment", "Expired", "Returned"), required: true },
    { key: "note", label: "Note", type: "text" },
  ],
};

export const DENTAL_ENTITIES: EntityDef[] = [chartEntry, plan, visit, labOrder, stockItem, stockMove];
