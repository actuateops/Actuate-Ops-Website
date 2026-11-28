// Numbers, money and names for people to read. Money is always kept as
// whole paise; it's shown in rupees with Indian digit grouping.

const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const two = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const one = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });

/** 12345600 → "₹1,23,456" (paise kept when there are any: "₹1,23,456.50"). */
export function money(paise: number | null | undefined, o: { exact?: boolean } = {}): string {
  if (paise === null || paise === undefined || !Number.isFinite(paise)) return "–";
  const neg = paise < 0;
  const rupees = Math.abs(paise) / 100;
  const s = o.exact || !Number.isInteger(rupees) ? two.format(rupees) : whole.format(rupees);
  return `${neg ? "−" : ""}₹${s}`;
}

/** Short form for stats: ₹1.2 lakh, ₹3.4 crore, ₹85,000. */
export function moneyShort(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "–";
  const r = Math.abs(paise) / 100;
  const sign = paise < 0 ? "−" : "";
  if (r >= 1e7) return `${sign}₹${one.format(r / 1e7)} crore`;
  if (r >= 1e5) return `${sign}₹${one.format(r / 1e5)} lakh`;
  return `${sign}₹${whole.format(Math.round(r))}`;
}

/** "1,234.50" or "1234" as typed → paise. Empty or invalid gives null. */
export function parseRupees(s: string): number | null {
  const t = s.replace(/[₹,\s]/g, "");
  if (!t) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

/** Paise → "1234.5" for an input box. */
export const rupeesInput = (paise: number | null | undefined) =>
  paise === null || paise === undefined ? "" : String(Math.round(paise) / 100);

export const num = (n: number | null | undefined) => (n === null || n === undefined ? "–" : whole.format(n));

/** "+919845012345" → "+91 98450 12345". */
export function phone(p: string | null | undefined): string {
  if (!p) return "";
  const m = /^\+91(\d{5})(\d{5})$/.exec(p);
  return m ? `+91 ${m[1]} ${m[2]}` : p;
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

/** "1 h 20 min" from minutes. */
export function duration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return [h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ") || "0 min";
}

/** A WhatsApp chat link: wa.me with digits only. */
export const waLink = (p: string, text?: string) => `https://wa.me/${p.replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
