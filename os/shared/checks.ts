// Checks on each bill a CA firm's client sends: plain software, the same
// whether a model or the rules read the bill. A bill that fails any check
// waits for a person.

import { formatDate, formatMonth } from "./dates.ts";
import { money } from "./format.ts";
import { checkGstin, normaliseInvoiceNo, stateName, stateOfGstin } from "./gst.ts";

export interface Check {
  key: string;
  ok: boolean;
  label: string;
  detail?: string;
}

export interface DocLike {
  id: string;
  kind: string | null;
  party?: string | null;
  gstin: string | null;
  number: string | null;
  date: string | null;
  taxable: number | null;
  cgst: number | null;
  sgst: number | null;
  igst: number | null;
  cess?: number | null;
  total: number | null;
  filename?: string;
  status?: string | null;
}

export const BILL_KINDS = ["purchase_bill", "sales_invoice", "credit_note", "debit_note", "expense"];
export const PURCHASE_KINDS = ["purchase_bill", "credit_note", "debit_note", "expense"];

const dupKey = (d: DocLike) => `${d.kind === "sales_invoice" ? "S" : "P"}|${(d.gstin || d.party || "").toUpperCase().trim()}|${normaliseInvoiceNo(d.number ?? "")}`;

/** `own` is the client's GSTINs; `others` the client's other documents (to spot duplicates). */
export function docChecks(d: DocLike, o: { own: string[]; period: string; others: DocLike[] }): Check[] {
  if (!d.kind) return [{ key: "read", ok: false, label: "What it is", detail: "Not read yet. Choose what kind of document this is and fill in the details." }];
  if (!BILL_KINDS.includes(d.kind)) return [{ key: "read", ok: true, label: "Sorted", detail: "Not a bill, so there's nothing to add up." }];
  const out: Check[] = [];
  const tax = (d.cgst ?? 0) + (d.sgst ?? 0) + (d.igst ?? 0) + (d.cess ?? 0);

  out.push(d.number ? { key: "number", ok: true, label: "Invoice number" } : { key: "number", ok: false, label: "Invoice number", detail: "No invoice number found." });
  out.push(d.date ? { key: "date", ok: true, label: "Date" } : { key: "date", ok: false, label: "Date", detail: "No invoice date found." });

  if (d.gstin) {
    const g = checkGstin(d.gstin);
    out.push({ key: "gstin", ok: g.ok, label: "Their GSTIN", detail: g.ok ? `Valid, registered in ${stateName(g.state)}.` : g.problem });
  } else if (PURCHASE_KINDS.includes(d.kind)) {
    out.push({ key: "gstin", ok: false, label: "Their GSTIN", detail: "No supplier GSTIN, so input tax credit can't be claimed on it." });
  }

  if (d.total !== null && d.taxable !== null) {
    const sum = d.taxable + tax;
    const ok = Math.abs(sum - d.total) <= 100;
    out.push({ key: "sum", ok, label: "Adds up", detail: ok ? "Taxable value plus tax equals the total." : `Taxable value plus tax is ${money(sum)}, but the total says ${money(d.total)}.` });
  } else {
    out.push({ key: "sum", ok: false, label: "Adds up", detail: "The taxable value or the total is missing." });
  }

  if ((d.igst ?? 0) > 0 && ((d.cgst ?? 0) > 0 || (d.sgst ?? 0) > 0)) out.push({ key: "split", ok: false, label: "Tax type", detail: "It charges IGST and CGST/SGST together." });
  else if (Math.abs((d.cgst ?? 0) - (d.sgst ?? 0)) > 100) out.push({ key: "split", ok: false, label: "Tax type", detail: "CGST and SGST should be equal." });

  const theirs = stateOfGstin(d.gstin);
  const ours = stateOfGstin(o.own[0]);
  if (theirs && ours && tax > 0) {
    const same = theirs === ours;
    const ok = same ? (d.igst ?? 0) === 0 : (d.cgst ?? 0) === 0 && (d.sgst ?? 0) === 0;
    out.push({
      key: "place",
      ok,
      label: "Place of supply",
      detail: ok
        ? same
          ? "Same state, so CGST and SGST."
          : "Different states, so IGST."
        : same
          ? `Both are in ${stateName(ours)}, so this should be CGST and SGST, not IGST.`
          : `They're in ${stateName(theirs)} and the client is in ${stateName(ours)}, so this should be IGST.`,
    });
  }

  if (d.date && o.period && d.date.slice(0, 7) !== o.period) {
    out.push({ key: "period", ok: false, label: "Month", detail: `Dated ${formatDate(d.date)}, outside ${formatMonth(o.period)}. Check it belongs in this month.` });
  }

  if (d.number) {
    const key = dupKey(d);
    const dup = o.others.find((x) => x.id !== d.id && x.status !== "rejected" && x.number && BILL_KINDS.includes(x.kind ?? "") && dupKey(x) === key);
    out.push(dup ? { key: "duplicate", ok: false, label: "Duplicate", detail: `Looks like the same bill as ${dup.filename || dup.number}.` } : { key: "duplicate", ok: true, label: "Not a duplicate" });
  }
  return out;
}

export const allPass = (checks: Check[] | null | undefined) => !!checks?.length && checks.every((c) => c.ok);
export const failed = (checks: Check[] | null | undefined) => (checks ?? []).filter((c) => !c.ok);
