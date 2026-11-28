// Every entity of the three products. Each install keeps all of them in one
// table; the product decides which modules (and so which entities) are on.

import { invoiceTotals } from "./invoice.ts";
import { opts, type EntityDef, type FieldDef } from "./schema.ts";

const LANGUAGES = opts(["en", "English"], ["hi", "Hindi"], ["kn", "Kannada"], ["ta", "Tamil"], ["te", "Telugu"], ["ml", "Malayalam"], ["mr", "Marathi"], ["gu", "Gujarati"], ["bn", "Bengali"]);
const PAY_MODES = opts(["upi", "UPI"], ["cash", "Cash"], ["card", "Card"], ["bank", "Bank transfer"], ["cheque", "Cheque"]);

const invoiceRow: FieldDef[] = [
  { key: "desc", label: "Item", type: "text", required: true, max: 200 },
  { key: "hsn", label: "HSN/SAC", type: "text", max: 12 },
  { key: "qty", label: "Qty", type: "number", required: true, min: 0, default: 1 },
  { key: "rate", label: "Rate", type: "money", required: true },
  { key: "tax", label: "GST %", type: "percent", default: 0 },
];

const sameStateOf = (d: Record<string, unknown>) => d.inter_state !== true;

// ---------- Shared by all three ----------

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

// ---------- Dental OS ----------

const provider: EntityDef = {
  name: "provider",
  module: "team",
  label: "Dentist",
  plural: "Dentists",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "kind", label: "Works here", type: "select", options: opts(["in_house", "Full time"], ["visiting", "Visiting consultant"]), default: "in_house", list: true },
    { key: "specialty", label: "Specialty", type: "select", options: opts("General dentist", "Endodontist", "Orthodontist", "Periodontist", "Prosthodontist", "Oral surgeon", "Pedodontist", "Implantologist", "Cosmetic dentist"), list: true },
    { key: "phone", label: "Phone", type: "phone" },
    { key: "reg_no", label: "Dental council registration", type: "text", more: true, max: 40 },
    { key: "colour", label: "Colour on the calendar", type: "colour", default: "#2563eb" },
    { key: "payout", label: "Consultant's share of fees (%)", type: "percent", hint: "For visiting consultants: their share of the fees for their procedures.", more: true },
    { key: "hours", label: "Working hours", type: "json", hidden: true },
    { key: "active", label: "Taking appointments", type: "boolean", default: true },
  ],
};

const chair: EntityDef = {
  name: "chair",
  module: "settings",
  label: "Chair",
  plural: "Chairs",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true },
    { key: "active", label: "In use", type: "boolean", default: true, list: true },
  ],
};

const treatment: EntityDef = {
  name: "treatment",
  module: "settings",
  label: "Treatment",
  plural: "Treatments and prices",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "name", label: "Treatment", type: "text", required: true, list: true, search: true },
    { key: "category", label: "Category", type: "select", options: opts("Consultation", "Preventive", "Restorative", "Endodontics", "Prosthodontics", "Orthodontics", "Periodontics", "Surgery", "Cosmetic", "Implants", "Paediatric", "Imaging"), list: true },
    { key: "duration", label: "Chair time (minutes)", type: "number", required: true, min: 5, max: 480, default: 30, list: true },
    { key: "price", label: "Price", type: "money", required: true, list: true },
    { key: "tax", label: "GST %", type: "percent", default: 0, hint: "Treatment is usually exempt. Cosmetic procedures and products can be taxable.", more: true },
    { key: "recall_months", label: "Recall after (months)", type: "number", min: 0, max: 36, more: true, hint: "For check-ups and cleanings: when to remind the patient to come back." },
    { key: "active", label: "Offered", type: "boolean", default: true },
  ],
};

const patient: EntityDef = {
  name: "patient",
  module: "patients",
  label: "Patient",
  plural: "Patients",
  titleKey: "name",
  sort: "title",
  number: { key: "code", prefix: "P" },
  statuses: opts(["active", "Active", "good"], ["inactive", "Not visiting", "neutral"]),
  fields: [
    { key: "code", label: "Patient no.", type: "text", readOnly: true, list: true, search: true },
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "phone", label: "Mobile", type: "phone", list: true, search: true },
    { key: "whatsapp", label: "Uses WhatsApp on this number", type: "boolean", default: true },
    { key: "gender", label: "Gender", type: "select", options: opts("Female", "Male", "Other") },
    { key: "dob", label: "Date of birth", type: "date" },
    { key: "language", label: "Language for messages", type: "select", options: LANGUAGES, default: "en" },
    { key: "alert", label: "Medical alert", type: "text", hint: "Shown in red wherever this patient appears, e.g. 'Diabetic, on blood thinners'.", wide: true },
    { key: "allergies", label: "Allergies", type: "tags" },
    { key: "conditions", label: "Conditions", type: "tags" },
    { key: "medicines", label: "Current medicines", type: "tags" },
    { key: "email", label: "Email", type: "email", more: true },
    { key: "family", label: "Family (to group relatives)", type: "text", more: true, search: true },
    { key: "address", label: "Address", type: "textarea", more: true },
    { key: "referred_by", label: "Referred by", type: "text", more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true, wide: true },
    { key: "last_visit", label: "Last visit", type: "date", readOnly: true, list: true },
    { key: "recall_due", label: "Recall due", type: "date", readOnly: true },
    { key: "recalled_on", label: "Recall sent", type: "text", hidden: true },
    { key: "review_on", label: "Review asked", type: "text", hidden: true },
    { key: "status", label: "Status", type: "select", options: [], default: "active" },
  ],
};
patient.fields.find((f) => f.key === "status")!.options = patient.statuses;

export const APPOINTMENT_STATUSES = opts(
  ["booked", "Booked", "info"],
  ["confirmed", "Confirmed", "brand"],
  ["arrived", "Waiting", "warn"],
  ["in_chair", "In the chair", "warn"],
  ["done", "Done", "good"],
  ["no_show", "No-show", "bad"],
  ["cancelled", "Cancelled", "neutral"],
);

const appointment: EntityDef = {
  name: "appointment",
  module: "calendar",
  label: "Appointment",
  plural: "Appointments",
  titleKey: "patient_name",
  sort: "start",
  promote: { parent: "patient_id", ref: "provider_id", day: "start", start: "start", end: "end" },
  statuses: APPOINTMENT_STATUSES,
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "patient_name", label: "Patient", type: "text", readOnly: true, list: true, search: true },
    { key: "provider_id", label: "Dentist", type: "ref", ref: "provider", required: true },
    { key: "chair_id", label: "Chair", type: "ref", ref: "chair" },
    { key: "treatment_id", label: "Treatment", type: "ref", ref: "treatment" },
    { key: "treatment_name", label: "For", type: "text", list: true, search: true },
    { key: "start", label: "Starts", type: "datetime", required: true, list: true },
    { key: "end", label: "Ends", type: "datetime", required: true },
    { key: "source", label: "Booked by", type: "select", options: opts(["staff", "Front desk"], ["phone", "Phone call"], ["whatsapp", "WhatsApp"], ["online", "Booking page"], ["walk_in", "Walk-in"]), default: "staff" },
    { key: "notes", label: "Notes", type: "textarea" },
    { key: "status", label: "Status", type: "select", options: APPOINTMENT_STATUSES, default: "booked", list: true },
    { key: "reminded_at", label: "Reminder sent", type: "text", hidden: true },
    { key: "review_asked", label: "Review asked", type: "boolean", hidden: true },
  ],
};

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

const prescription: EntityDef = {
  name: "prescription",
  module: "clinical",
  label: "Prescription",
  plural: "Prescriptions",
  titleKey: "date",
  sort: "-day",
  promote: { parent: "patient_id", ref: "provider_id", day: "date" },
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "provider_id", label: "Dentist", type: "ref", ref: "provider", required: true },
    { key: "date", label: "Date", type: "date", required: true },
    {
      key: "items",
      label: "Medicines",
      type: "items",
      columns: [
        { key: "drug", label: "Medicine", type: "text", required: true },
        { key: "dose", label: "Dose", type: "text", max: 40 },
        { key: "frequency", label: "How often", type: "text", max: 40 },
        { key: "days", label: "Days", type: "number", min: 0, max: 365 },
        { key: "notes", label: "Instructions", type: "text", max: 80 },
      ],
      wide: true,
    },
    { key: "advice", label: "Advice", type: "textarea", wide: true },
  ],
};

const consent: EntityDef = {
  name: "consent",
  module: "clinical",
  label: "Consent form",
  plural: "Consent forms",
  titleKey: "form",
  sort: "-updated",
  promote: { parent: "patient_id", day: "signed_on" },
  fields: [
    { key: "patient_id", label: "Patient", type: "ref", ref: "patient", required: true },
    { key: "form", label: "Form", type: "text", required: true },
    { key: "text", label: "Text", type: "textarea", required: true, max: 12000 },
    { key: "signed_name", label: "Signed by", type: "text" },
    { key: "signature", label: "Signature", type: "json", hidden: true },
    { key: "signed_on", label: "Signed on", type: "date" },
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

// ---------- CA OS ----------

export const CA_SERVICES = opts(
  ["gst", "GST returns"],
  ["tds", "TDS"],
  ["itr", "Income tax return"],
  ["advance_tax", "Advance tax"],
  ["tax_audit", "Tax audit"],
  ["roc", "ROC filings"],
  ["accounts", "Bookkeeping"],
  ["gstr9", "GST annual return"],
);

const client: EntityDef = {
  name: "client",
  module: "clients",
  label: "Client",
  plural: "Clients",
  titleKey: "name",
  sort: "title",
  number: { key: "code", prefix: "C" },
  promote: { ref: "assignee" },
  statuses: opts(["active", "Active", "good"], ["paused", "Paused", "warn"], ["left", "Left", "neutral"]),
  fields: [
    { key: "code", label: "Client no.", type: "text", readOnly: true, list: true, search: true },
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "kind", label: "Type", type: "select", options: opts("Individual", "Proprietorship", "Partnership", "LLP", "Company", "Trust", "HUF"), required: true, list: true },
    { key: "pan", label: "PAN", type: "text", max: 10, search: true },
    {
      key: "gstins",
      label: "GST registrations",
      type: "items",
      columns: [
        { key: "gstin", label: "GSTIN", type: "text", required: true, max: 15 },
        { key: "trade_name", label: "Trade name", type: "text" },
        { key: "filing", label: "Files", type: "select", options: opts(["monthly", "Monthly"], ["qrmp", "Quarterly (QRMP)"]), default: "monthly" },
      ],
      wide: true,
      search: true,
    },
    { key: "tan", label: "TAN", type: "text", max: 10 },
    { key: "cin", label: "CIN or LLPIN", type: "text", max: 21, more: true },
    { key: "contact", label: "Contact person", type: "text", list: true },
    { key: "phone", label: "Mobile", type: "phone", search: true },
    { key: "email", label: "Email", type: "email", search: true },
    { key: "language", label: "Language for messages", type: "select", options: LANGUAGES, default: "en" },
    { key: "services", label: "Services", type: "multiselect", options: CA_SERVICES, wide: true },
    { key: "audit", label: "Tax audit applies (ITR due 31 October)", type: "boolean" },
    { key: "fee", label: "Monthly retainer", type: "money", list: true },
    { key: "assignee", label: "Handled by", type: "user", list: true },
    { key: "group", label: "Group (related businesses)", type: "text", more: true, search: true },
    { key: "address", label: "Address", type: "textarea", more: true },
    { key: "notes", label: "Notes", type: "textarea", more: true, wide: true },
    { key: "portal_key", label: "Portal key", type: "text", hidden: true },
    { key: "status", label: "Status", type: "select", options: [], default: "active" },
  ],
};
client.fields.find((f) => f.key === "status")!.options = client.statuses;

export const COMPLIANCE_STATUSES = opts(
  ["pending", "Not started", "neutral"],
  ["waiting", "Waiting on client", "warn"],
  ["in_progress", "In progress", "info"],
  ["review", "For partner review", "warn"],
  ["approved", "Signed off", "brand"],
  ["filed", "Filed", "good"],
  ["na", "Not needed", "neutral"],
);

const compliance: EntityDef = {
  name: "compliance",
  module: "compliance",
  label: "Due item",
  plural: "Compliance calendar",
  titleKey: "form",
  sort: "day",
  promote: { parent: "client_id", ref: "assignee", day: "due" },
  statuses: COMPLIANCE_STATUSES,
  fields: [
    { key: "client_id", label: "Client", type: "ref", ref: "client", required: true },
    { key: "client_name", label: "Client", type: "text", readOnly: true, list: true, search: true },
    { key: "form", label: "Return or form", type: "text", required: true, list: true, search: true },
    { key: "service", label: "Service", type: "select", options: CA_SERVICES },
    { key: "period", label: "Period", type: "text", required: true, list: true },
    { key: "gstin", label: "GSTIN", type: "text", more: true },
    { key: "due", label: "Due", type: "date", required: true, list: true },
    { key: "assignee", label: "Who", type: "user", list: true },
    { key: "status", label: "Status", type: "select", options: COMPLIANCE_STATUSES, default: "pending", list: true },
    { key: "reviewed_by", label: "Signed off by", type: "user", readOnly: true },
    { key: "filed_on", label: "Filed on", type: "date" },
    { key: "ack", label: "Acknowledgement or ARN", type: "text", max: 40 },
    { key: "notes", label: "Notes", type: "textarea", more: true },
  ],
};

export const DOC_KINDS = opts(
  ["sales_invoice", "Sales invoice"],
  ["purchase_bill", "Purchase bill"],
  ["credit_note", "Credit note"],
  ["debit_note", "Debit note"],
  ["bank_statement", "Bank statement"],
  ["expense", "Expense bill"],
  ["sales_register", "Sales register (Excel)"],
  ["purchase_register", "Purchase register (Excel)"],
  ["other", "Other"],
);

const doc: EntityDef = {
  name: "doc",
  module: "documents",
  label: "Document",
  plural: "Documents",
  titleKey: "filename",
  sort: "-updated",
  promote: { parent: "client_id", day: "date", amount: "total" },
  statuses: opts(["new", "Just in", "info"], ["needs_review", "Check this", "warn"], ["accepted", "Accepted", "good"], ["rejected", "Rejected", "neutral"]),
  fields: [
    { key: "client_id", label: "Client", type: "ref", ref: "client", required: true },
    { key: "client_name", label: "Client", type: "text", readOnly: true, list: true, search: true },
    { key: "period", label: "Month", type: "text", required: true, max: 7, list: true },
    { key: "filename", label: "File", type: "text", list: true, search: true },
    { key: "file_id", label: "File", type: "text", hidden: true },
    { key: "source", label: "Came by", type: "select", options: opts(["upload", "Upload link"], ["email", "Email"], ["whatsapp", "WhatsApp"], ["staff", "Staff"]), default: "staff" },
    { key: "kind", label: "What it is", type: "select", options: DOC_KINDS, list: true },
    { key: "party", label: "Supplier or customer", type: "text", search: true, list: true },
    { key: "gstin", label: "Their GSTIN", type: "text", max: 15, search: true },
    { key: "number", label: "Invoice no.", type: "text", search: true },
    { key: "date", label: "Invoice date", type: "date" },
    { key: "place", label: "Place of supply (state code)", type: "text", max: 2, more: true },
    { key: "taxable", label: "Taxable value", type: "money" },
    { key: "cgst", label: "CGST", type: "money" },
    { key: "sgst", label: "SGST", type: "money" },
    { key: "igst", label: "IGST", type: "money" },
    { key: "cess", label: "Cess", type: "money", more: true },
    { key: "total", label: "Total", type: "money", list: true },
    { key: "rows", label: "Rows (from a register)", type: "json", hidden: true },
    { key: "confidence", label: "Confidence", type: "number", hidden: true },
    { key: "checks", label: "Checks", type: "json", hidden: true },
    { key: "read_by", label: "Read by", type: "text", hidden: true },
    { key: "note", label: "Note", type: "text", more: true },
    { key: "status", label: "Status", type: "select", options: [], default: "new", list: true },
  ],
};
doc.fields.find((f) => f.key === "status")!.options = doc.statuses;

const gstr2b: EntityDef = {
  name: "gstr2b",
  module: "gst",
  label: "GSTR-2B",
  plural: "GSTR-2B files",
  titleKey: "period",
  sort: "-updated",
  promote: { parent: "client_id" },
  fields: [
    { key: "client_id", label: "Client", type: "ref", ref: "client", required: true },
    { key: "period", label: "Month", type: "text", required: true, max: 7 },
    { key: "gstin", label: "GSTIN", type: "text", max: 15 },
    { key: "filename", label: "File", type: "text" },
    { key: "entries", label: "Entries", type: "json", hidden: true },
  ],
};

const dsc: EntityDef = {
  name: "dsc",
  module: "dsc",
  label: "Digital signature",
  plural: "DSC register",
  titleKey: "holder",
  sort: "day",
  promote: { parent: "client_id", day: "expires_on" },
  fields: [
    { key: "client_id", label: "Client", type: "ref", ref: "client", required: true },
    { key: "client_name", label: "Client", type: "text", readOnly: true, list: true, search: true },
    { key: "holder", label: "Holder", type: "text", required: true, list: true, search: true },
    { key: "kind", label: "Class", type: "select", options: opts(["class3", "Class 3 (signing)"], ["class3_enc", "Class 3 (signing and encryption)"], ["dgft", "DGFT"]), default: "class3" },
    { key: "provider", label: "Issued by", type: "select", options: opts("eMudhra", "Capricorn", "Sify", "Vsign", "Pantasign", "IDsign", "Other"), list: true },
    { key: "issued_on", label: "Issued", type: "date" },
    { key: "expires_on", label: "Expires", type: "date", required: true, list: true },
    { key: "location", label: "Token is", type: "select", options: opts(["with_firm", "With us"], ["with_client", "With the client"]), default: "with_firm", list: true },
    { key: "notes", label: "Notes", type: "textarea", more: true },
  ],
};

const notice: EntityDef = {
  name: "notice",
  module: "notices",
  label: "Notice",
  plural: "Notices",
  titleKey: "form",
  sort: "day",
  promote: { parent: "client_id", ref: "assignee", day: "due_on", amount: "demand" },
  statuses: opts(["open", "To answer", "bad"], ["drafting", "Drafting reply", "warn"], ["replied", "Replied", "info"], ["closed", "Closed", "good"]),
  fields: [
    { key: "client_id", label: "Client", type: "ref", ref: "client", required: true },
    { key: "client_name", label: "Client", type: "text", readOnly: true, list: true, search: true },
    { key: "authority", label: "From", type: "select", options: opts("GST", "Income tax", "ROC", "Other"), required: true, list: true },
    { key: "form", label: "Notice", type: "text", required: true, list: true, search: true, placeholder: "e.g. ASMT-10, Section 143(1)" },
    { key: "ref_no", label: "Reference no.", type: "text", search: true },
    { key: "period", label: "Period", type: "text" },
    { key: "issued_on", label: "Issued", type: "date" },
    { key: "due_on", label: "Reply by", type: "date", list: true },
    { key: "demand", label: "Demand", type: "money", list: true },
    { key: "text", label: "Notice text", type: "textarea", wide: true, max: 20000, hint: "Paste the text of the notice. AI summarises it below." },
    { key: "summary", label: "Summary", type: "json", hidden: true },
    { key: "assignee", label: "Who", type: "user" },
    { key: "notes", label: "Notes", type: "textarea", more: true },
    { key: "status", label: "Status", type: "select", options: [], default: "open", list: true },
  ],
};
notice.fields.find((f) => f.key === "status")!.options = notice.statuses;

const timesheet: EntityDef = {
  name: "timesheet",
  module: "work",
  label: "Time entry",
  plural: "Timesheets",
  titleKey: "note",
  sort: "-day",
  promote: { parent: "client_id", ref: "user_id", day: "date", amount: "minutes" },
  fields: [
    { key: "client_id", label: "Client", type: "ref", ref: "client", required: true },
    { key: "client_name", label: "Client", type: "text", readOnly: true, list: true },
    { key: "user_id", label: "Who", type: "user", required: true, list: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "minutes", label: "Minutes", type: "number", required: true, min: 1, max: 1440, list: true },
    { key: "note", label: "What", type: "text", list: true },
  ],
};

// ---------- Event OS ----------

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

export const ENTITIES: Record<string, EntityDef> = Object.fromEntries(
  [
    invoice,
    payment,
    task,
    provider,
    chair,
    treatment,
    patient,
    appointment,
    chartEntry,
    plan,
    visit,
    prescription,
    consent,
    labOrder,
    stockItem,
    stockMove,
    client,
    compliance,
    doc,
    gstr2b,
    dsc,
    notice,
    timesheet,
    customer,
    enquiry,
    proposal,
    event,
    vendor,
    booking,
    payout,
    expense,
    runsheet,
    guest,
    pkg,
  ].map((e) => [e.name, e]),
);

export const entity = (name: string): EntityDef | undefined => ENTITIES[name];

/** Which entities each product uses. Anything else is a 404 on that install. */
export const PRODUCT_ENTITIES: Record<string, string[]> = {
  dental: ["invoice", "payment", "provider", "chair", "treatment", "patient", "appointment", "chart", "plan", "visit", "prescription", "consent", "lab_order", "stock_item", "stock_move"],
  ca: ["invoice", "payment", "task", "client", "compliance", "doc", "gstr2b", "dsc", "notice", "timesheet"],
  events: ["invoice", "payment", "task", "customer", "enquiry", "proposal", "event", "vendor", "booking", "payout", "expense", "runsheet", "guest", "package"],
};

/** Fields only the platform sets (numbers, totals paid, sign-offs), never a generic form. */
export const PROTECTED: Record<string, string[]> = {
  invoice: ["status", "paid", "number"],
  payment: ["receipt"],
  proposal: ["accepted_name", "accepted_at", "number"],
  client: ["portal_key"],
  guest: ["checked_in"],
  compliance: ["reviewed_by"],
  booking: ["paid"],
  patient: ["code", "last_visit", "recall_due"],
};
