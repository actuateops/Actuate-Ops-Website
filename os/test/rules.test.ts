// The rules that are plain software, not AI: what a client's books and
// calendar depend on.

import { describe, expect, it } from "vitest";
import { checkGstin, gstinCheckChar, normaliseInvoiceNo, splitTax } from "../shared/gst.ts";
import { findSlots, pickOffer, clashFor } from "../shared/slots.ts";
import { dueInMonth, dueId } from "../shared/compliance.ts";
import { reconcile, parse2b } from "../shared/recon.ts";
import { invoiceTotals, rupeesInWords, balance } from "../shared/invoice.ts";
import { docChecks } from "../shared/checks.ts";
import { dentalIntent, enquiryFacts, rsvpAnswer, noticeSummary, docFacts, findDay } from "../shared/understand.ts";
import { cleanRecord, normalisePhone } from "../shared/schema.ts";
import { entity } from "../shared/entities.ts";
import { fyOf } from "../shared/dates.ts";
import { tallyXml } from "../shared/tally.ts";
import { upiLink } from "../shared/upi.ts";

describe("GST", () => {
  it("knows a GSTIN's check digit", () => {
    const first = "27AAPFU0939F1Z";
    expect(gstinCheckChar(first)).toBe("V");
    expect(checkGstin("27AAPFU0939F1ZV")).toMatchObject({ ok: true, state: "27", pan: "AAPFU0939F" });
    expect(checkGstin("27AAPFU0939F1ZX").problem).toMatch(/check digit/);
    expect(checkGstin("99AAPFU0939F1ZV").ok).toBe(false);
  });
  it("splits tax by place of supply", () => {
    expect(splitTax(100_000, 18, true)).toEqual({ cgst: 9000, sgst: 9000, igst: 0 });
    expect(splitTax(100_000, 18, false)).toEqual({ cgst: 0, sgst: 0, igst: 18000 });
  });
  it("matches invoice numbers written differently", () => {
    expect(normaliseInvoiceNo("SF/26-27/0412")).toBe(normaliseInvoiceNo("sf 26 27 412"));
  });
});

describe("Slots", () => {
  const hours = { mon: [["10:00", "14:00"]] as [string, string][], tue: [] };
  it("offers only free times inside the hours, one chair each", () => {
    const slots = findSlots({ day: "2026-11-30", duration: 30, providers: [{ id: "a" }], clinicHours: hours, chairs: ["c1"], booked: [{ start: "2026-11-30T10:00", end: "2026-11-30T11:00", provider_id: "a", chair_id: "c1" }], step: 30 });
    expect(slots[0]!.start).toBe("2026-11-30T11:00");
    expect(slots.at(-1)!.start).toBe("2026-11-30T13:30");
  });
  it("never offers a visiting dentist on a day they don't work", () => {
    const visiting = { id: "v", hours: { tue: [["17:00", "21:00"]] as [string, string][] } };
    expect(findSlots({ day: "2026-11-30", duration: 30, providers: [visiting], clinicHours: hours, chairs: [], booked: [] })).toEqual([]);
  });
  it("offers two times well apart, and spots clashes", () => {
    const s = (t: string) => ({ start: `2026-11-30T${t}`, end: `2026-11-30T${t}`, provider_id: "a", chair_id: null });
    expect(pickOffer([s("10:00"), s("10:15"), s("10:30"), s("11:00")]).map((x) => x.start.slice(11))).toEqual(["10:00", "11:00"]);
    expect(clashFor({ start: "2026-11-30T10:30", end: "2026-11-30T11:00", provider_id: "a", chair_id: null }, [{ start: "2026-11-30T10:00", end: "2026-11-30T10:45", provider_id: "a", chair_id: null }])).not.toBeNull();
  });
});

describe("Compliance calendar", () => {
  const client = { id: "c", name: "X", kind: "company", services: ["gst", "tds", "roc", "itr"], gstins: [{ gstin: "24AAACX1234X1Z5", filing: "monthly" }] };
  it("lists the month's due dates", () => {
    const nov = dueInMonth(client, "2026-11").map((d) => `${d.form} ${d.due}`);
    expect(nov).toContain("GSTR-1 2026-11-11");
    expect(nov).toContain("GSTR-3B 2026-11-20");
    expect(nov).toContain("TDS payment 2026-11-07");
    expect(nov).toContain("MGT-7 (annual return) 2026-11-29");
  });
  it("uses QRMP dates and the audit deadline", () => {
    const q = dueInMonth({ ...client, gstins: [{ gstin: "24AAACX1234X1Z5", filing: "qrmp" }] }, "2026-10").map((d) => `${d.form} ${d.due}`);
    expect(q).toContain("GSTR-3B (quarterly) 2026-10-22");
    expect(dueInMonth(client, "2026-10").some((d) => d.form === "Income tax return" && d.due === "2026-10-31")).toBe(true);
  });
  it("keeps ids stable, so nothing is added twice", () => {
    expect(dueId("c", "GSTR-1", "Oct 2026", "g")).toBe(dueId("c", "GSTR-1", "Oct 2026", "g"));
    expect(dueId("c", "GSTR-1", "Oct 2026", "g")).not.toBe(dueId("c", "GSTR-1", "Nov 2026", "g"));
  });
});

describe("GSTR-2B match", () => {
  const book = (n: string, cgst: number) => ({ id: n, gstin: "24AAACX1234X1Z5", party: "X", number: n, date: "2026-10-05", taxable: 100_000, cgst, sgst: cgst, igst: 0, cess: 0, total: 100_000 + 2 * cgst });
  it("sorts bills into matched, differs, missing and unknown", () => {
    const twob = parse2b({ data: { gstin: "24ME", rtnprd: "102026", docdata: { b2b: [{ ctin: "24AAACX1234X1Z5", inv: [{ inum: "A/1", dt: "05-10-2026", val: 1180, txval: 1000, cgst: 90, sgst: 90 }, { inum: "A/2", dt: "05-10-2026", val: 1100, txval: 1000, cgst: 50, sgst: 50 }, { inum: "A/9", dt: "05-10-2026", val: 2360, txval: 2000, cgst: 180, sgst: 180 }] }] } } });
    expect(twob.period).toBe("2026-10");
    const r = reconcile([book("A/1", 9000), book("A/2", 9000), book("A/3", 9000)], twob.entries);
    expect([r.summary.matched, r.summary.differs, r.summary.notIn2b, r.summary.notInBooks]).toEqual([1, 1, 1, 1]);
    expect(r.summary.itcAtRisk).toBe(18_000);
    expect(r.summary.itcMissing).toBe(36_000);
  });
  it("pairs a bill whose number was written differently, by supplier, amount and date", () => {
    const twob = parse2b({ data: { rtnprd: "102026", docdata: { b2b: [{ ctin: "24AAACX1234X1Z5", inv: [{ inum: "A-0003", dt: "06-10-2026", val: 1180, txval: 1000, cgst: 90, sgst: 90 }] }] } } });
    const r = reconcile([book("A/3X", 9000)], twob.entries);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ status: "differs" });
    expect(r.rows[0]!.note).toMatch(/Invoice number differs/);
  });
});

describe("Invoices", () => {
  it("adds up rows, discount and tax", () => {
    const t = invoiceTotals([{ desc: "Fees", qty: 1, rate: 1_000_000, tax: 18 }], 100_000, true);
    expect(t).toMatchObject({ subtotal: 1_000_000, taxable: 900_000, cgst: 81_000, sgst: 81_000, total: 1_062_000 });
    expect(balance(1_062_000, [{ amount: 62_000 }]).status).toBe("part_paid");
  });
  it("writes amounts in words, Indian style", () => {
    expect(rupeesInWords(12_345_650)).toBe("One lakh twenty-three thousand four hundred and fifty-six rupees and fifty paise");
  });
  it("numbers by financial year", () => {
    expect(fyOf("2027-03-31")).toBe("26-27");
    expect(fyOf("2027-04-01")).toBe("27-28");
  });
  it("makes UPI links and Tally vouchers", () => {
    expect(upiLink({ vpa: "a@bank", name: "Clinic", amount: 150_000 })).toBe("upi://pay?pa=a%40bank&pn=Clinic&cu=INR&am=1500.00");
    const xml = tallyXml({ company: "Co", kind: "purchase", vouchers: [{ date: "2026-10-05", number: "A/1", party: "X & Y", gstin: "", taxable: 100_000, cgst: 9000, sgst: 9000, igst: 0, cess: 0, total: 118_000 }] });
    expect(xml).toContain("<LEDGERNAME>X &amp; Y</LEDGERNAME>");
    expect(xml).toContain("<AMOUNT>-1000.00</AMOUNT>");
  });
});

describe("Document checks", () => {
  it("catches a bad GSTIN, wrong sums and the wrong tax type", () => {
    const failed = docChecks({ id: "1", kind: "purchase_bill", gstin: "27AAPFU0939F1ZX", number: "1", date: "2026-10-01", taxable: 100_000, cgst: 9000, sgst: 9000, igst: 0, total: 120_000 }, { own: ["24AAACX1234X1Z5"], period: "2026-10", others: [] })
      .filter((c) => !c.ok)
      .map((c) => c.key);
    expect(failed.sort()).toEqual(["gstin", "place", "sum"]);
  });
});

describe("Reading messages without a model", () => {
  const today = "2026-11-28";
  it("understands patients", () => {
    expect(dentalIntent("Can I book a cleaning on Monday after 6?", today)).toMatchObject({ intent: "book", day: "2026-11-30", after: "18:00", treatment: "cleaning" });
    expect(dentalIntent("Severe pain and swelling since last night", today)).toMatchObject({ intent: "clinical", urgent: true });
    expect(dentalIntent("2", today)).toMatchObject({ intent: "choose", choice: 2 });
    expect(dentalIntent("कल शाम को आ सकते हैं?", today).language).toBe("hi");
    expect(findDay("next thursday", today)).toBe("2026-12-03");
  });
  it("pulls facts from enquiries and RSVPs", () => {
    expect(enquiryFacts("Hi, I'm Neha. Wedding in Jaipur on 14 Feb, around 300 guests, budget 40 lakh", today)).toMatchObject({ event_type: "wedding", date: "2027-02-14", city: "Jaipur", guests: 300, budget: 400_000_000, name: "Neha" });
    expect(enquiryFacts("I am looking for a planner", today).name).toBeNull();
    expect(rsvpAnswer("Yes we will come, 3 of us")).toEqual({ answer: "yes", pax: 3 });
    expect(rsvpAnswer("Sorry, we can't make it").answer).toBe("no");
  });
  it("summarises notices and reads bills", () => {
    const n = noticeSummary("FORM GST ASMT-10. FY 2025-26. Excess input tax credit of Rs. 1,84,320 claimed. Reply by 05/12/2026.", today);
    expect(n).toMatchObject({ authority: "GST", form: "ASMT-10", period: "FY 2025-26", demand: 18_432_000, reply_by: "2026-12-05" });
    expect(n.summary).toContain("reply by 5 Dec 2026");
    const f = docFacts("TAX INVOICE\nSold by: Ajay Traders\nGSTIN: 27AAPFU0939F1ZV\nBill to: Me\nGSTIN: 24AAACX1234X1Z5\nInvoice No: AT/77\nInvoice Date: 03/10/2026\nTaxable value: 1,000.00\nIGST @ 18%: 180.00\nInvoice total: 1,180.00", ["24AAACX1234X1Z5"]);
    expect(f).toMatchObject({ kind: "purchase_bill", party: "Ajay Traders", gstin: "27AAPFU0939F1ZV", number: "AT/77", date: "2026-10-03", taxable: 100_000, igst: 18_000, total: 118_000 });
  });
});

describe("Records", () => {
  it("validates and cleans input", () => {
    const def = entity("patient")!;
    expect(cleanRecord(def, { name: "  Asha  ", phone: "098450 12345" })).toMatchObject({ ok: true, data: { name: "Asha", phone: "+919845012345", status: "active" } });
    expect(cleanRecord(def, { name: "" })).toMatchObject({ ok: false, error: { field: "name" } });
    expect(normalisePhone("+44 20 7946 0958")).toBe("+442079460958");
  });
});
