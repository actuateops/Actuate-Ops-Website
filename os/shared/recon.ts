// GSTR-2B against the purchase register: plain software. A bill counts as
// matched when the supplier's GSTIN and the invoice number agree and the
// amounts agree within a rupee. Credit for a bill that isn't in GSTR-2B can't
// be claimed yet, so its tax is "at risk".

import { fromDmy } from "./dates.ts";
import { normaliseInvoiceNo } from "./gst.ts";

export interface BookEntry {
  id: string;
  gstin: string;
  party: string;
  number: string;
  date: string;
  taxable: number;
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
  total: number;
  credit?: boolean;
}

export interface TwoBEntry {
  ctin: string;
  trdnm: string;
  inum: string;
  dt: string;
  val: number;
  txval: number;
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
  itcavl: string;
  rev: string;
  note: boolean;
}

export type ReconStatus = "matched" | "differs" | "not_in_2b" | "not_in_books";

export interface ReconRow {
  status: ReconStatus;
  book?: BookEntry;
  twob?: TwoBEntry;
  note: string;
}

export interface ReconSummary {
  matched: number;
  differs: number;
  notIn2b: number;
  notInBooks: number;
  itcBooks: number;
  itc2b: number;
  itcAtRisk: number;
  itcMissing: number;
}

const tax = (e: { igst: number; cgst: number; sgst: number; cess: number }) => e.igst + e.cgst + e.sgst + e.cess;
const rs = (v: unknown) => Math.round((Number(v) || 0) * 100);

/** Reads GSTR-2B as downloaded from the GST portal (JSON). Amounts become paise. */
export function parse2b(json: unknown): { gstin: string; period: string; entries: TwoBEntry[] } {
  const root = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const data = (root.data && typeof root.data === "object" ? root.data : root) as Record<string, unknown>;
  const docdata = (data.docdata ?? {}) as Record<string, unknown>;
  const entries: TwoBEntry[] = [];
  const sum = (inv: Record<string, unknown>, k: string) => {
    if (inv[k] !== undefined) return rs(inv[k]);
    const items = Array.isArray(inv.items) ? (inv.items as Record<string, unknown>[]) : [];
    return items.reduce((s, it) => s + rs(it[k]), 0);
  };
  for (const sup of (Array.isArray(docdata.b2b) ? docdata.b2b : []) as Record<string, unknown>[]) {
    for (const inv of (Array.isArray(sup.inv) ? sup.inv : []) as Record<string, unknown>[]) {
      entries.push({
        ctin: String(sup.ctin ?? "").toUpperCase(),
        trdnm: String(sup.trdnm ?? ""),
        inum: String(inv.inum ?? ""),
        dt: fromDmy(String(inv.dt ?? "")) ?? "",
        val: rs(inv.val),
        txval: sum(inv, "txval"),
        igst: sum(inv, "igst"),
        cgst: sum(inv, "cgst"),
        sgst: sum(inv, "sgst"),
        cess: sum(inv, "cess"),
        itcavl: String(inv.itcavl ?? "Y"),
        rev: String(inv.rev ?? "N"),
        note: false,
      });
    }
  }
  for (const sup of (Array.isArray(docdata.cdnr) ? docdata.cdnr : []) as Record<string, unknown>[]) {
    for (const nt of (Array.isArray(sup.nt) ? sup.nt : []) as Record<string, unknown>[]) {
      const sign = String(nt.typ ?? "C").toUpperCase() === "C" ? -1 : 1;
      entries.push({
        ctin: String(sup.ctin ?? "").toUpperCase(),
        trdnm: String(sup.trdnm ?? ""),
        inum: String(nt.ntnum ?? ""),
        dt: fromDmy(String(nt.dt ?? "")) ?? "",
        val: sign * rs(nt.val),
        txval: sign * sum(nt, "txval"),
        igst: sign * sum(nt, "igst"),
        cgst: sign * sum(nt, "cgst"),
        sgst: sign * sum(nt, "sgst"),
        cess: sign * sum(nt, "cess"),
        itcavl: String(nt.itcavl ?? "Y"),
        rev: String(nt.rev ?? "N"),
        note: true,
      });
    }
  }
  const rtn = String(data.rtnprd ?? "");
  const period = /^\d{6}$/.test(rtn) ? `${rtn.slice(2)}-${rtn.slice(0, 2)}` : "";
  return { gstin: String(data.gstin ?? "").toUpperCase(), period, entries };
}

export function reconcile(books: BookEntry[], twob: TwoBEntry[], tolerance = 100): { rows: ReconRow[]; summary: ReconSummary } {
  const rows: ReconRow[] = [];
  const left = new Map<string, TwoBEntry[]>();
  const keyOf = (gstin: string, no: string) => `${gstin.toUpperCase()}|${normaliseInvoiceNo(no)}`;
  for (const e of twob) {
    const k = keyOf(e.ctin, e.inum);
    left.set(k, [...(left.get(k) ?? []), e]);
  }
  const take = (k: string) => {
    const list = left.get(k);
    const e = list?.shift();
    if (list && !list.length) left.delete(k);
    return e;
  };
  const unmatchedBooks: BookEntry[] = [];
  for (const b of books) {
    const e = take(keyOf(b.gstin, b.number));
    if (!e) {
      unmatchedBooks.push(b);
      continue;
    }
    const dTax = Math.abs(tax(b) - tax(e));
    const dTaxable = Math.abs(b.taxable - e.txval);
    if (dTax <= tolerance && dTaxable <= tolerance) rows.push({ status: "matched", book: b, twob: e, note: e.itcavl === "N" ? "In GSTR-2B, but marked as credit not available." : "" });
    else rows.push({ status: "differs", book: b, twob: e, note: `Amounts differ: tax in books ${(tax(b) / 100).toFixed(2)}, in GSTR-2B ${(tax(e) / 100).toFixed(2)}.` });
  }
  // A second pass for numbers written differently: same supplier, same total, dates within 5 days.
  for (const b of unmatchedBooks) {
    let found: [string, TwoBEntry] | null = null;
    for (const [k, list] of left) {
      const e = list[0]!;
      if (e.ctin !== b.gstin.toUpperCase()) continue;
      const days = e.dt && b.date ? Math.abs((Date.parse(e.dt) - Date.parse(b.date)) / 86_400_000) : 99;
      if (Math.abs(tax(e) - tax(b)) <= tolerance && Math.abs(e.txval - b.taxable) <= tolerance && days <= 5) {
        found = [k, e];
        break;
      }
    }
    if (found) {
      take(found[0]);
      rows.push({ status: "differs", book: b, twob: found[1], note: `Invoice number differs: "${b.number}" in books, "${found[1].inum}" in GSTR-2B.` });
    } else rows.push({ status: "not_in_2b", book: b, note: "Not in GSTR-2B: the supplier hasn't filed it, or filed it under another GSTIN or number." });
  }
  for (const list of left.values()) for (const e of list) rows.push({ status: "not_in_books", twob: e, note: "In GSTR-2B but not in the books: ask the client for this bill." });

  const summary: ReconSummary = {
    matched: rows.filter((r) => r.status === "matched").length,
    differs: rows.filter((r) => r.status === "differs").length,
    notIn2b: rows.filter((r) => r.status === "not_in_2b").length,
    notInBooks: rows.filter((r) => r.status === "not_in_books").length,
    itcBooks: books.reduce((s, b) => s + tax(b), 0),
    itc2b: twob.filter((e) => e.itcavl !== "N").reduce((s, e) => s + tax(e), 0),
    itcAtRisk: rows.filter((r) => r.status === "not_in_2b").reduce((s, r) => s + tax(r.book!), 0),
    itcMissing: rows.filter((r) => r.status === "not_in_books").reduce((s, r) => s + tax(r.twob!), 0),
  };
  return { rows, summary };
}
