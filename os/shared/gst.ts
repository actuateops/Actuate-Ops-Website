// GST rules that are plain software: GSTIN format and check digit, state
// codes, and how tax splits between CGST + SGST (same state) and IGST.

/** GST state and territory codes. */
export const STATES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "97": "Other Territory",
};

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_FORMAT = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_FORMAT = /^[A-Z]{5}\d{4}[A-Z]$/;

/** The 15th character of a GSTIN, from its first 14 (Luhn mod 36). */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = CHARS.indexOf(first14[i]!);
    const p = v * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36]!;
}

export interface GstinCheck {
  ok: boolean;
  problem?: string;
  state?: string;
  pan?: string;
}

/** Format, state code and check digit. */
export function checkGstin(raw: string): GstinCheck {
  const g = raw.trim().toUpperCase();
  if (!GSTIN_FORMAT.test(g)) return { ok: false, problem: "Not in the GSTIN format (15 characters: state, PAN, entity, Z, check)." };
  const state = g.slice(0, 2);
  if (!STATES[state]) return { ok: false, problem: `State code ${state} doesn't exist.` };
  if (gstinCheckChar(g.slice(0, 14)) !== g[14]) return { ok: false, problem: "The check digit is wrong: probably a typo." };
  return { ok: true, state, pan: g.slice(2, 12) };
}

export const isValidPan = (pan: string) => PAN_FORMAT.test(pan.trim().toUpperCase());

/** PAN's fourth letter says who holds it. */
export function panHolder(pan: string): string {
  const kinds: Record<string, string> = { P: "Individual", C: "Company", H: "HUF", F: "Firm or LLP", A: "Association of persons", T: "Trust", B: "Body of individuals", L: "Local authority", J: "Artificial juridical person", G: "Government" };
  return kinds[pan.trim().toUpperCase()[3] ?? ""] ?? "Unknown";
}

export const stateName = (code: string | null | undefined) => (code ? (STATES[code] ?? code) : "");
export const stateOfGstin = (gstin: string | null | undefined) => (gstin && /^\d{2}/.test(gstin) ? gstin.slice(0, 2) : null);

export interface TaxSplit {
  cgst: number;
  sgst: number;
  igst: number;
}

/** Tax in paise on a taxable value in paise: CGST + SGST within a state, IGST across states. */
export function splitTax(taxable: number, ratePercent: number, sameState: boolean): TaxSplit {
  const tax = Math.round((taxable * ratePercent) / 100);
  if (!sameState) return { cgst: 0, sgst: 0, igst: tax };
  const half = Math.round(tax / 2);
  return { cgst: half, sgst: tax - half, igst: 0 };
}

/**
 * GSTR-3B under QRMP is due on the 22nd for these states and on the 24th
 * for the rest (by the state in the GSTIN).
 */
export const QRMP_22 = new Set(["22", "23", "24", "27", "29", "30", "32", "33", "36", "37", "26", "34", "35", "31"]);

/** Invoice numbers as suppliers and books write them differ in spaces, dashes and leading zeros. */
export function normaliseInvoiceNo(s: string): string {
  return s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, " ")
    .trim()
    .split(/\s+/)
    .map((part) => part.replace(/^0+(?=\d)/, ""))
    .join("");
}
