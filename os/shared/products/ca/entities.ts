// CA OS's own kinds of record: clients, the compliance calendar, documents,
// GSTR-2B files, the DSC register, notices and timesheets. Invoices,
// payments and tasks are shared (shared/entities/common.ts).

import { opts, type EntityDef } from "../../schema.ts";
import { LANGUAGES } from "../../entities/common.ts";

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

export const CA_ENTITIES: EntityDef[] = [client, compliance, doc, gstr2b, dsc, notice, timesheet];

export const CA_PROTECTED: Record<string, string[]> = {
  client: ["portal_key"],
  compliance: ["reviewed_by"],
};
