// Invoice sums. Each row has a quantity, a rate in paise and a GST rate;
// tax is worked out per row, and split into CGST + SGST or IGST by place of
// supply. Dental treatment is usually exempt (rate 0); professional fees and
// event services are usually 18%. The rates on each row decide.

import { splitTax } from "./gst.ts";

export interface InvoiceRow {
  id?: string;
  desc: string;
  qty: number;
  rate: number;
  tax?: number | null;
  hsn?: string;
}

export interface InvoiceTotals {
  subtotal: number;
  discount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  total: number;
  rows: (InvoiceRow & { amount: number; taxAmount: number })[];
}

export function invoiceTotals(rows: InvoiceRow[], discount = 0, sameState = true): InvoiceTotals {
  const lines = rows.map((r) => ({ ...r, amount: Math.round((Number(r.qty) || 0) * (Number(r.rate) || 0)), taxAmount: 0 }));
  const subtotal = lines.reduce((s, r) => s + r.amount, 0);
  const disc = Math.min(Math.max(0, Math.round(discount || 0)), subtotal);
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  for (const r of lines) {
    // The discount is shared across rows in proportion to their amount.
    const share = subtotal ? Math.round((r.amount * disc) / subtotal) : 0;
    const t = splitTax(r.amount - share, Number(r.tax) || 0, sameState);
    r.taxAmount = t.cgst + t.sgst + t.igst;
    cgst += t.cgst;
    sgst += t.sgst;
    igst += t.igst;
  }
  const taxable = subtotal - disc;
  const tax = cgst + sgst + igst;
  return { subtotal, discount: disc, taxable, cgst, sgst, igst, tax, total: taxable + tax, rows: lines };
}

export interface PaymentLike {
  amount: number;
}

export function balance(total: number, payments: PaymentLike[]): { paid: number; due: number; status: "unpaid" | "part_paid" | "paid" } {
  const paid = payments.reduce((s, p) => s + (p.amount || 0), 0);
  const due = Math.max(0, total - paid);
  return { paid, due, status: paid <= 0 ? "unpaid" : due > 0 ? "part_paid" : "paid" };
}

/** An amount in words, Indian style, for invoices: "Fifty six thousand six hundred and forty rupees". */
export function rupeesInWords(paise: number): string {
  const ones = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  const below100 = (n: number) => (n < 20 ? ones[n]! : `${tens[Math.floor(n / 10)]}${n % 10 ? `-${ones[n % 10]}` : ""}`);
  const below1000 = (n: number) => {
    const h = Math.floor(n / 100);
    const r = n % 100;
    return [h ? `${ones[h]} hundred` : "", r ? `${h ? "and " : ""}${below100(r)}` : ""].filter(Boolean).join(" ");
  };
  const rupees = Math.floor(Math.abs(paise) / 100);
  const p = Math.abs(paise) % 100;
  if (rupees === 0 && p === 0) return "Zero rupees";
  const parts: string[] = [];
  const crore = Math.floor(rupees / 1e7);
  const lakh = Math.floor((rupees % 1e7) / 1e5);
  const thousand = Math.floor((rupees % 1e5) / 1000);
  const rest = rupees % 1000;
  if (crore) parts.push(`${below1000(crore)} crore`);
  if (lakh) parts.push(`${below100(lakh)} lakh`);
  if (thousand) parts.push(`${below100(thousand)} thousand`);
  if (rest) parts.push(below1000(rest));
  let s = rupees ? `${parts.join(" ")} rupees` : "";
  if (p) s += `${s ? " and " : ""}${below100(p)} paise`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
