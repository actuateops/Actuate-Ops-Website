// The CA firm's compliance calendar: standard due dates for each client and
// service. Plain software. The government often extends dates; the firm
// changes any date in the app and the change sticks.

import { addDays, lastDayOfMonth, prevMonth } from "./dates.ts";
import { QRMP_22 } from "./gst.ts";

export interface ClientLike {
  id: string;
  name: string;
  kind?: string;
  services?: string[];
  gstins?: { gstin: string; filing?: string }[];
  tan?: string;
  audit?: boolean;
  assignee?: string;
}

export interface DueItem {
  id: string;
  form: string;
  service: string;
  period: string;
  due: string;
  gstin?: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
/** Start year of the financial year a month belongs to. */
const fyStartOf = (ym: string) => (Number(ym.slice(5, 7)) >= 4 ? Number(ym.slice(0, 4)) : Number(ym.slice(0, 4)) - 1);
const fyText = (start: number) => `${start}-${String(start + 1).slice(2)}`;
/** Quarter of the financial year: April-June is 1. */
const quarterOf = (ym: string) => Math.floor(((Number(ym.slice(5, 7)) + 8) % 12) / 3) + 1;
const isQuarterEnd = (ym: string) => ["06", "09", "12", "03"].includes(ym.slice(5, 7));

/** A stable id, so generating twice never makes duplicates. */
export function dueId(clientId: string, form: string, period: string, gstin = ""): string {
  const key = `${clientId}|${form}|${period}|${gstin}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return `cmp_${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

/** Everything a client has falling due in one month (YYYY-MM). */
export function dueInMonth(c: ClientLike, ym: string): DueItem[] {
  const services = new Set(c.services ?? []);
  const out: DueItem[] = [];
  const add = (service: string, form: string, period: string, day: number | "last", gstin?: string) => {
    const due = day === "last" ? lastDayOfMonth(ym) : `${ym}-${String(day).padStart(2, "0")}`;
    out.push({ id: dueId(c.id, form, period, gstin), form, service, period, due, gstin });
  };
  const month = Number(ym.slice(5, 7));
  const last = prevMonth(ym); // the month being reported
  const fy = fyStartOf(ym);

  if (services.has("gst")) {
    for (const g of c.gstins ?? []) {
      if (!g.gstin) continue;
      if (g.filing === "qrmp") {
        if (isQuarterEnd(last)) {
          const q = `Q${quarterOf(last)} ${fyText(fyStartOf(last))}`;
          add("gst", "GSTR-1 (quarterly)", q, 13, g.gstin);
          add("gst", "GSTR-3B (quarterly)", q, QRMP_22.has(g.gstin.slice(0, 2)) ? 22 : 24, g.gstin);
        } else {
          add("gst", "IFF (optional)", monthLabel(last), 13, g.gstin);
          add("gst", "PMT-06 (tax payment)", monthLabel(last), 25, g.gstin);
        }
      } else {
        add("gst", "GSTR-1", monthLabel(last), 11, g.gstin);
        add("gst", "GSTR-3B", monthLabel(last), 20, g.gstin);
      }
    }
  }
  if (services.has("gstr9") && month === 12) {
    for (const g of c.gstins ?? []) if (g.gstin) add("gstr9", "GSTR-9 (annual return)", `FY ${fyText(fy - 1)}`, 31, g.gstin);
  }
  if (services.has("tds")) {
    // Tax deducted in a month is paid by the 7th of the next; March's by 30 April.
    if (month === 4) add("tds", "TDS payment", monthLabel(last), 30);
    else add("tds", "TDS payment", monthLabel(last), 7);
    // Quarterly returns: Q1 by 31 July, Q2 by 31 October, Q3 by 31 January,
    // Q4 by 31 May (Q4 belongs to the financial year that ended in March).
    const quarter: Record<number, number> = { 7: 1, 10: 2, 1: 3, 5: 4 };
    const q = quarter[month];
    if (q) add("tds", "TDS return (24Q/26Q)", `Q${q} ${fyText(q === 4 ? fy - 1 : fy)}`, 31);
  }
  if (services.has("advance_tax")) {
    const inst: Record<number, string> = { 6: "1st instalment (15%)", 9: "2nd instalment (45%)", 12: "3rd instalment (75%)", 3: "4th instalment (100%)" };
    if (inst[month]) add("advance_tax", `Advance tax, ${inst[month]}`, `FY ${fyText(fy)}`, 15);
  }
  const auditCase = c.audit === true || c.kind === "company";
  if (services.has("itr")) {
    if (month === 7 && !auditCase) add("itr", "Income tax return", `AY ${fyText(fy)}`, 31);
    if (month === 10 && auditCase) add("itr", "Income tax return", `AY ${fyText(fy)}`, 31);
  }
  if (services.has("tax_audit") && month === 9) add("tax_audit", "Tax audit report (3CA/3CB-3CD)", `FY ${fyText(fy - 1)}`, 30);
  if (services.has("roc")) {
    if (c.kind === "company") {
      if (month === 9) add("roc", "DIR-3 KYC (directors)", `FY ${fyText(fy)}`, 30);
      if (month === 10) {
        add("roc", "ADT-1 (auditor appointment)", `FY ${fyText(fy - 1)}`, 14);
        add("roc", "AOC-4 (financial statements)", `FY ${fyText(fy - 1)}`, 30);
      }
      if (month === 11) add("roc", "MGT-7 (annual return)", `FY ${fyText(fy - 1)}`, 29);
    } else if (c.kind === "llp") {
      if (month === 5) add("roc", "LLP Form 11 (annual return)", `FY ${fyText(fy - 1)}`, 30);
      if (month === 10) add("roc", "LLP Form 8 (accounts)", `FY ${fyText(fy - 1)}`, 30);
    }
  }
  return out;
}

/** Due items for a run of months starting at `fromYm`. */
export function dueBetween(c: ClientLike, fromYm: string, months: number): DueItem[] {
  const out: DueItem[] = [];
  let ym = fromYm;
  for (let i = 0; i < months; i++) {
    out.push(...dueInMonth(c, ym));
    ym = addDays(`${ym}-28`, 7).slice(0, 7);
  }
  return out;
}
