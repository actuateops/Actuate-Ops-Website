// The record model. Every business record (a patient, an appointment, a
// client, a bill, an event, a guest) is an entity defined here once and used
// three ways: the Worker validates and stores it, the generic screens draw
// its lists and forms, and bespoke screens read its typed data.

export type Tone = "neutral" | "brand" | "good" | "warn" | "bad" | "info";

export interface Option {
  value: string;
  label: string;
  tone?: Tone;
}

export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "money" // whole paise
  | "percent"
  | "date" // YYYY-MM-DD, local
  | "time" // HH:MM, local
  | "datetime" // YYYY-MM-DDTHH:MM, local
  | "select"
  | "multiselect"
  | "tags"
  | "phone"
  | "email"
  | "ref" // id of another record
  | "user" // id of a staff member
  | "boolean"
  | "items" // a list of rows with their own columns
  | "colour"
  | "json"; // anything else the product keeps (never shown in generic forms)

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: Option[];
  /** For "ref": the entity it points at. */
  ref?: string;
  /** For "items": the row's columns. */
  columns?: FieldDef[];
  hint?: string;
  placeholder?: string;
  /** Text: maximum length. Numbers: maximum value. */
  max?: number;
  min?: number;
  /** Shown as a column in lists. */
  list?: boolean;
  /** Included in search. */
  search?: boolean;
  /** Folded under "More details" in forms (less-used fields). */
  more?: boolean;
  /** Shown but not editable in generic forms. */
  readOnly?: boolean;
  /** Never shown in generic forms (kept by bespoke screens). */
  hidden?: boolean;
  /** A module the role needs as well, to see this field (view) or change it (edit): an instructor's pay needs Instructor pay. */
  module?: string;
  default?: unknown;
  /** Spans the full form width. */
  wide?: boolean;
}

export interface EntityDef {
  name: string;
  /** The module that owns it: decides who may see and change it. */
  module: string;
  label: string;
  plural: string;
  fields: FieldDef[];
  /** The field used as the record's title. */
  titleKey: string;
  /** Which fields fill the indexed columns. */
  promote?: Partial<Record<"parent" | "ref" | "day" | "start" | "end" | "amount", string>>;
  /** Values of the "status" field, with their colour. */
  statuses?: Option[];
  /** Default order in lists. */
  sort?: "title" | "-updated" | "day" | "-day" | "start" | "-start";
  /** Numbered on creation, per financial year: e.g. "P" gives P-0001. `byToday`: the year is the day it's made, not its date field. */
  number?: { key: string; prefix: string; fy?: boolean; byToday?: boolean };
  /** Money total computed from the data (invoices, plans, proposals). */
  amount?: (data: Record<string, unknown>) => number;
}

export interface Rec<T = Record<string, unknown>> {
  id: string;
  entity: string;
  parent_id: string | null;
  ref_id: string | null;
  status: string | null;
  title: string;
  day: string | null;
  start_at: string | null;
  end_at: string | null;
  amount: number | null;
  data: T;
  created_at: string;
  updated_at: string;
}

export const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATETIME = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;
const COLOUR = /^#[0-9a-f]{6}$/i;

const clean = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim() : "");

function validDate(s: string): boolean {
  if (!DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Indian numbers to +91XXXXXXXXXX; others kept with their country code. */
export function normalisePhone(v: string): string | null {
  const s = v.trim();
  if (!s) return "";
  const digits = s.replace(/\D/g, "");
  if (s.startsWith("+")) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`;
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
}

export const shortId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 10);

export interface FieldError {
  field: string;
  message: string;
}

type Result = { ok: true; value: unknown } | { ok: false; message: string };

function cleanValue(f: FieldDef, raw: unknown): Result {
  const ok = (value: unknown): Result => ({ ok: true, value });
  const bad = (message: string): Result => ({ ok: false, message });
  const empty = raw === undefined || raw === null || raw === "";
  if (empty) {
    if (f.required) return bad(`${f.label} is needed.`);
    if (f.type === "boolean") return ok(false);
    if (["multiselect", "tags", "items"].includes(f.type)) return ok([]);
    if (["number", "money", "percent"].includes(f.type)) return ok(null);
    if (f.type === "json") return ok(null);
    return ok("");
  }
  switch (f.type) {
    case "text":
    case "textarea": {
      const s = clean(raw);
      const max = f.max ?? (f.type === "text" ? 200 : 8000);
      if (f.required && !s) return bad(`${f.label} is needed.`);
      return s.length > max ? bad(`${f.label} is too long (${max} characters at most).`) : ok(s);
    }
    case "number":
    case "percent":
    case "money": {
      const n = typeof raw === "number" ? raw : Number(String(raw).replace(/,/g, ""));
      if (!Number.isFinite(n)) return bad(`${f.label} must be a number.`);
      if (f.type === "money" && !Number.isInteger(n)) return bad(`${f.label} must be whole paise.`);
      const min = f.min ?? (f.type === "money" || f.type === "percent" ? 0 : -1e12);
      const max = f.max ?? (f.type === "percent" ? 100 : 1e13);
      if (n < min || n > max) return bad(`${f.label} must be between ${min} and ${max}.`);
      return ok(n);
    }
    case "date": {
      const s = clean(raw);
      return validDate(s) ? ok(s) : bad(`${f.label} isn't a valid date.`);
    }
    case "time": {
      const s = clean(raw);
      return TIME.test(s) ? ok(s) : bad(`${f.label} isn't a valid time.`);
    }
    case "datetime": {
      const s = clean(raw).slice(0, 16);
      return DATETIME.test(s) && validDate(s.slice(0, 10)) ? ok(s) : bad(`${f.label} isn't a valid date and time.`);
    }
    case "select": {
      const s = clean(raw);
      return f.options?.some((o) => o.value === s) ? ok(s) : bad(`Choose ${f.label.toLowerCase()} from the list.`);
    }
    case "multiselect": {
      if (!Array.isArray(raw)) return bad(`${f.label} must be a list.`);
      const vals = [...new Set(raw.map(clean))].filter(Boolean);
      if (f.options && vals.some((v) => !f.options!.some((o) => o.value === v))) return bad(`Choose ${f.label.toLowerCase()} from the list.`);
      return ok(vals);
    }
    case "tags": {
      if (!Array.isArray(raw)) return bad(`${f.label} must be a list.`);
      const vals = [...new Set(raw.map(clean))].filter(Boolean).slice(0, 30);
      return vals.some((v) => v.length > 60) ? bad(`Each of ${f.label.toLowerCase()} must be 60 characters or fewer.`) : ok(vals);
    }
    case "phone": {
      const p = normalisePhone(String(raw));
      return p === null ? bad(`${f.label} doesn't look like a phone number.`) : ok(p);
    }
    case "email": {
      const s = clean(raw).toLowerCase();
      return EMAIL.test(s) && s.length <= 120 ? ok(s) : bad(`${f.label} doesn't look like an email address.`);
    }
    case "ref":
    case "user": {
      const s = clean(raw);
      return s.length <= 64 ? ok(s) : bad(`${f.label} isn't valid.`);
    }
    case "boolean":
      return ok(raw === true || raw === "true" || raw === 1 || raw === "1");
    case "colour": {
      const s = clean(raw);
      return COLOUR.test(s) ? ok(s.toLowerCase()) : bad(`${f.label} must be a colour like #1a73e8.`);
    }
    case "items": {
      if (!Array.isArray(raw)) return bad(`${f.label} must be a list.`);
      if (raw.length > 400) return bad(`${f.label} has too many rows.`);
      const rows: Record<string, unknown>[] = [];
      for (const [i, row] of raw.entries()) {
        if (!row || typeof row !== "object") return bad(`Row ${i + 1} of ${f.label.toLowerCase()} isn't valid.`);
        const r = row as Record<string, unknown>;
        const out: Record<string, unknown> = { id: typeof r.id === "string" && r.id.length <= 24 ? r.id : shortId() };
        for (const c of f.columns ?? []) {
          const res = cleanValue(c, r[c.key]);
          if (!res.ok) return bad(`${f.label}, row ${i + 1}: ${res.message}`);
          out[c.key] = res.value;
        }
        rows.push(out);
      }
      return ok(rows);
    }
    case "json": {
      try {
        const s = JSON.stringify(raw);
        return s.length > 400_000 ? bad(`${f.label} is too large.`) : ok(JSON.parse(s));
      } catch {
        return bad(`${f.label} isn't valid.`);
      }
    }
  }
}

/**
 * Checks a record's data against its definition. With `partial`, only the
 * fields present are checked (and the rest kept from `existing`).
 */
export function cleanRecord(
  def: EntityDef,
  input: Record<string, unknown>,
  existing: Record<string, unknown> = {},
  partial = false,
): { ok: true; data: Record<string, unknown> } | { ok: false; error: FieldError } {
  const data: Record<string, unknown> = { ...existing };
  for (const f of def.fields) {
    if (partial && !(f.key in input)) {
      if (!(f.key in data)) {
        const res = cleanValue({ ...f, required: false }, f.default);
        if (res.ok) data[f.key] = res.value;
      }
      continue;
    }
    const raw = f.key in input ? input[f.key] : f.default;
    const res = cleanValue(f, raw);
    if (!res.ok) return { ok: false, error: { field: f.key, message: res.message } };
    data[f.key] = res.value;
  }
  if (def.statuses && data.status && !def.statuses.some((s) => s.value === data.status)) {
    return { ok: false, error: { field: "status", message: "Choose a status from the list." } };
  }
  return { ok: true, data };
}

export interface Promoted {
  parent_id: string | null;
  ref_id: string | null;
  status: string | null;
  title: string;
  day: string | null;
  start_at: string | null;
  end_at: string | null;
  amount: number | null;
  search: string;
}

const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/** The indexed columns for a record's data. */
export function promote(def: EntityDef, data: Record<string, unknown>): Promoted {
  const p = def.promote ?? {};
  const day = p.day ? str(data[p.day]) : null;
  const searchBits = def.fields
    .filter((f) => f.search)
    .flatMap((f) => {
      const v = data[f.key];
      if (f.type === "phone" && typeof v === "string") return [v, v.replace(/^\+91/, "")];
      if (f.type === "items" && Array.isArray(v)) return v.flatMap((row) => Object.values(row as object).filter((x) => typeof x === "string"));
      if (Array.isArray(v)) return v.map(String);
      return v === null || v === undefined ? [] : [String(v)];
    });
  const amount = def.amount ? def.amount(data) : p.amount && typeof data[p.amount] === "number" ? (data[p.amount] as number) : null;
  // The title is always searchable.
  const title = data[def.titleKey];
  if (typeof title === "string" && !def.fields.find((f) => f.key === def.titleKey)?.search) searchBits.unshift(title);
  return {
    parent_id: p.parent ? str(data[p.parent]) : null,
    ref_id: p.ref ? str(data[p.ref]) : null,
    status: str(data.status),
    title: String(data[def.titleKey] ?? "").slice(0, 200),
    day: day ? day.slice(0, 10) : null,
    start_at: p.start ? str(data[p.start]) : null,
    end_at: p.end ? str(data[p.end]) : null,
    amount,
    search: searchBits.join(" ").toLowerCase().slice(0, 2000),
  };
}

export const optionLabel = (options: Option[] | undefined, value: unknown) =>
  options?.find((o) => o.value === value)?.label ?? (typeof value === "string" ? value : "");
export const optionTone = (options: Option[] | undefined, value: unknown): Tone => options?.find((o) => o.value === value)?.tone ?? "neutral";

/** Options from a plain list: ["Crown", "Bridge"] or [["crown", "Crown"]]. */
export const opts = (...items: (string | [string, string] | [string, string, Tone])[]): Option[] =>
  items.map((i) => (typeof i === "string" ? { value: i.toLowerCase().replace(/[^a-z0-9]+/g, "_"), label: i } : { value: i[0], label: i[1], tone: i[2] }));
