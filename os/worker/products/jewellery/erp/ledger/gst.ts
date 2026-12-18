// The month's GST summary, for the accountant (GSTR-1 and GSTR-3B are
// filed by them; this is what they need, not a filing). Outward supplies
// from issued bills, each row taxed the way the bill itself is (3% on
// jewellery, 5% on job work, the delivery charge at its rate), grouped by
// HSN or SAC code and rate; bills to customers with a GSTIN (B2B) apart
// from the rest (B2C); online refunds in the month, for credit notes; and
// inward supplies from received purchases, with the input tax by rate
// (claimable only on a supplier's bill with a good GSTIN). Then the net.
// Also the exports: the summary and receipts as CSV, and sales and
// purchase vouchers as Tally XML (shared/tally.ts).
import { formatMonth, lastDayOfMonth } from "../../../../../shared/dates.ts";
import { checkGstin, stateOfGstin } from "../../../../../shared/gst.ts";
import { csv, hsnSummary, modeLabel, rowTaxes, rupees, taxInRefund, taxTotals, type BillTax } from "../../../../../shared/products/jewellery/ledger.ts";
import { tallyXml, DEFAULT_LEDGERS, type TallyLedgers, type TallyVoucher } from "../../../../../shared/tally.ts";
import type { Rec } from "../../../../../shared/schema.ts";
import { getSetting, listAll } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import type { Inv, Pay } from "../../../../billing.ts";
import { brandOf, businessOf } from "../../../../settings.ts";
import { day, settingsOf } from "../../core.ts";
import { RECEIVED, savedGstRate, type Purchase, type Supplier } from "../purchases/core.ts";
import { refundsIn, type Show } from "./daybook.ts";

const BILLED = ["issued", "part_paid", "paid"];
const goodGstin = (g: string | null | undefined) => !!g && checkGstin(g).ok;

/** The month's issued bills, each with its rows' tax. */
export async function monthBills(env: Env, month: string): Promise<{ bill: Rec<Inv>; tax: BillTax }[]> {
  const bills = await listAll<Inv>(env.DB, "invoice", { status: BILLED, from: `${month}-01`, to: lastDayOfMonth(month), sort: "day" });
  return bills.map((b) => ({ bill: b, tax: { id: b.id, b2b: goodGstin(b.data.party_gstin), rows: rowTaxes(b.data.items ?? [], b.data.discount ?? 0, b.data.inter_state !== true) } }));
}

/** Received purchases dated in the month, with their GST split by the supplier's state. */
export async function monthPurchases(env: Env, month: string) {
  const [bills, sups, business, s] = await Promise.all([listAll<Purchase>(env.DB, "purchase", { status: RECEIVED, from: `${month}-01`, to: lastDayOfMonth(month), sort: "day" }), listAll<Supplier>(env.DB, "supplier", {}), businessOf(env), settingsOf(env)]);
  const byId = new Map(sups.map((x) => [x.id, x]));
  const ours = stateOfGstin(business.gstin);
  return bills.map((b) => {
    const sup = byId.get(b.data.supplier_id);
    const theirs = stateOfGstin(sup?.data.gstin);
    const same = !theirs || !ours || theirs === ours;
    const rate = savedGstRate(b.data, s);
    // The saved tax is the bill's; the split follows it so the parts add up.
    const tax = b.data.tax;
    const cgst = same ? Math.round(tax / 2) : 0;
    return { bill: b, supplier: sup ?? null, gstin: sup?.data.gstin ?? "", rate, taxable: b.data.subtotal, cgst, sgst: same ? tax - cgst : 0, igst: same ? 0 : tax, tax, claimable: goodGstin(sup?.data.gstin) };
  });
}

export async function gstView(env: Env, month: string, show: Show) {
  const today = todayOf(env);
  const out = show.billing ? await monthBills(env, month) : [];
  const taxes = out.map((x) => x.tax);
  const hsn = hsnSummary(taxes);
  const all = taxTotals(taxes);
  const b2b = taxTotals(taxes.filter((t) => t.b2b));
  const b2c = taxTotals(taxes.filter((t) => !t.b2b));
  const cancelled = show.billing ? (await listAll<Inv>(env.DB, "invoice", { status: ["cancelled"], from: `${month}-01`, to: lastDayOfMonth(month) })).length : 0;
  const refunds = show.shop
    ? (await refundsIn(env, `${month}-01`, lastDayOfMonth(month))).map((r) => {
        const tax = taxInRefund(r.refund.amount, r.order.data.tax ?? 0, r.order.data.total ?? 0);
        return { id: `${r.order.id}-${r.n}`, date: r.date, date_label: day(r.date, today), order_id: r.order.id, number: r.order.data.number, name: r.order.data.name, amount: r.refund.amount, taxable: r.refund.amount - tax, tax, reference: r.refund.reference };
      })
    : [];
  const refundTax = refunds.reduce((s, r) => s + r.tax, 0);
  const inward = show.purchases ? await monthPurchases(env, month) : [];
  const rates = [...new Set(inward.map((x) => x.rate))].sort((a, b) => a - b);
  const byRate = rates.map((rate) => {
    const xs = inward.filter((x) => x.rate === rate);
    const ok = xs.filter((x) => x.claimable);
    return { rate, count: xs.length, taxable: xs.reduce((s, x) => s + x.taxable, 0), cgst: ok.reduce((s, x) => s + x.cgst, 0), sgst: ok.reduce((s, x) => s + x.sgst, 0), igst: ok.reduce((s, x) => s + x.igst, 0), tax: ok.reduce((s, x) => s + x.tax, 0), not_claimable: xs.filter((x) => !x.claimable).reduce((s, x) => s + x.tax, 0) };
  });
  const input = byRate.reduce((s, r) => s + r.tax, 0);
  const output = all.tax - refundTax;
  return {
    month,
    month_label: formatMonth(month),
    to: lastDayOfMonth(month) > today ? today : lastDayOfMonth(month),
    partial: lastDayOfMonth(month) > today,
    outward: { hsn, totals: all, b2b, b2c, cancelled },
    refunds: { items: refunds, amount: refunds.reduce((s, r) => s + r.amount, 0), taxable: refunds.reduce((s, r) => s + r.taxable, 0), tax: refundTax },
    inward: { by_rate: byRate, count: inward.length, taxable: inward.reduce((s, x) => s + x.taxable, 0), tax: input, not_claimable: byRate.reduce((s, r) => s + r.not_claimable, 0), no_gstin: inward.filter((x) => !x.claimable).length },
    net: { output, input, payable: output - input },
    parts: { billing: show.billing, shop: show.shop, purchases: show.purchases },
  };
}

/** The summary as one CSV, section by section. */
export async function gstCsv(env: Env, month: string, show: Show): Promise<string> {
  const v = await gstView(env, month, show);
  const rows: (string | number)[][] = [];
  rows.push([`GST summary for ${v.month_label}, for the accountant. Not a filing.`, "", "", "", "", "", "", ""]);
  rows.push(["Outward supplies by HSN", "Description", "Rate %", "Bills", "Taxable", "CGST", "SGST", "IGST"]);
  for (const h of v.outward.hsn) rows.push([h.hsn || "None", h.label, h.rate, h.bills, rupees(h.taxable), rupees(h.cgst), rupees(h.sgst), rupees(h.igst)]);
  rows.push(["Total", "", "", v.outward.totals.count, rupees(v.outward.totals.taxable), rupees(v.outward.totals.cgst), rupees(v.outward.totals.sgst), rupees(v.outward.totals.igst)]);
  rows.push(["B2B (customers with a GSTIN)", "", "", v.outward.b2b.count, rupees(v.outward.b2b.taxable), rupees(v.outward.b2b.cgst), rupees(v.outward.b2b.sgst), rupees(v.outward.b2b.igst)]);
  rows.push(["B2C", "", "", v.outward.b2c.count, rupees(v.outward.b2c.taxable), rupees(v.outward.b2c.cgst), rupees(v.outward.b2c.sgst), rupees(v.outward.b2c.igst)]);
  rows.push(["Online refunds (for credit notes)", "", "", v.refunds.items.length, rupees(v.refunds.taxable), "", "", `GST in them ${rupees(v.refunds.tax)}`]);
  rows.push(["Inward supplies by rate", "", "Rate %", "Bills", "Taxable", "CGST", "SGST", "IGST"]);
  for (const r of v.inward.by_rate) rows.push(["Purchases", "", r.rate, r.count, rupees(r.taxable), rupees(r.cgst), rupees(r.sgst), rupees(r.igst)]);
  rows.push(["Output GST less refunds", "", "", "", "", "", "", rupees(v.net.output)]);
  rows.push(["Input GST claimable", "", "", "", "", "", "", rupees(v.net.input)]);
  rows.push(["Net, before any balance in your books", "", "", "", "", "", "", rupees(v.net.payable)]);
  return csv(["Section", "Detail", "Rate %", "Count", "Taxable (₹)", "CGST (₹)", "SGST (₹)", "IGST (₹)"], rows);
}

/** Every bill's line for the month, as a CSV: what GSTR-1's B2B and B2C tables are made from. */
export async function salesCsv(env: Env, month: string): Promise<string> {
  const bills = await monthBills(env, month);
  const rows: (string | number)[][] = [];
  for (const { bill, tax } of bills) {
    const t = taxTotals([tax]);
    rows.push([bill.data.date, bill.data.number, bill.data.party_name, bill.data.party_gstin || "", tax.b2b ? "B2B" : "B2C", rupees(t.taxable), rupees(t.cgst), rupees(t.sgst), rupees(t.igst), rupees(t.taxable + t.tax)]);
  }
  return csv(["Date", "Bill", "Customer", "GSTIN", "Type", "Taxable (₹)", "CGST (₹)", "SGST (₹)", "IGST (₹)", "Total (₹)"], rows);
}

/** Payments received in the month (receipts), as a CSV. */
export async function receiptsCsv(env: Env, month: string): Promise<string> {
  const pays = await listAll<Pay>(env.DB, "payment", { from: `${month}-01`, to: lastDayOfMonth(month), sort: "day" });
  const bills = new Map((await listAll<Inv>(env.DB, "invoice", { ids: [...new Set(pays.map((p) => p.data.invoice_id))] })).map((b) => [b.id, b]));
  const rows = [...pays].sort((a, b) => a.data.date.localeCompare(b.data.date) || a.created_at.localeCompare(b.created_at)).map((p) => [p.data.date, p.data.receipt || "", bills.get(p.data.invoice_id)?.data.number || "Advance on an order", p.data.party_name, modeLabel(p.data.mode), p.data.reference || "", rupees(p.data.amount)]);
  return csv(["Date", "Receipt", "Bill", "Customer", "Paid by", "Reference", "Amount (₹)"], rows);
}

/** Sales or purchase vouchers for the month, as a Tally import file. */
export async function tallyFor(env: Env, month: string, kind: "sales" | "purchase"): Promise<string> {
  const [business, brand, ledgers] = await Promise.all([businessOf(env), brandOf(env), getSetting<TallyLedgers>(env.DB, "tally", DEFAULT_LEDGERS)]);
  const company = business.legal_name || brand.name;
  let vouchers: TallyVoucher[];
  if (kind === "sales") {
    vouchers = (await monthBills(env, month)).map(({ bill, tax }) => {
      const t = taxTotals([tax]);
      return { date: bill.data.date, number: bill.data.number, party: bill.data.party_name || "Cash sales", gstin: bill.data.party_gstin || "", taxable: t.taxable, cgst: t.cgst, sgst: t.sgst, igst: t.igst, cess: 0, total: t.taxable + t.tax };
    });
  } else {
    vouchers = (await monthPurchases(env, month)).map((x) => ({ date: x.bill.data.date, number: x.bill.data.bill_no || x.bill.data.number, party: x.bill.data.supplier_name, gstin: x.gstin, taxable: x.taxable, cgst: x.cgst, sgst: x.sgst, igst: x.igst, cess: 0, total: x.bill.data.total }));
  }
  return tallyXml({ company, kind, vouchers, ledgers });
}
