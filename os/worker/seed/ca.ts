// Mehra Rao & Associates, Ahmedabad: a made-up CA firm with two partners,
// four staff and two dozen clients. Six months of due dates (mostly filed),
// last month's bills for Shreeji Textiles as real text files (read by the
// same pipeline as anything a client sends) with a GSTR-2B to match, notices,
// DSCs, tasks, timesheets and fee invoices.

import { dueBetween } from "../../shared/compliance.ts";
import { docChecks, type DocLike } from "../../shared/checks.ts";
import { addDays, addMonths, formatMonth, lastDayOfMonth, prevMonth } from "../../shared/dates.ts";
import { gstinCheckChar } from "../../shared/gst.ts";
import { invoiceTotals } from "../../shared/invoice.ts";
import { noticeSummary } from "../../shared/understand.ts";
import { parse2b } from "../../shared/recon.ts";
import { createRec, setSetting, updateRec } from "../db.ts";
import { nowOf, todayOf } from "../context.ts";
import type { Env } from "../env.ts";
import { attachFile, saveFile } from "../files.ts";
import { readDocument } from "../ca.ts";
import { Batch, Numberer, rng, seedUsers, stamp, type Rng } from "./kit.ts";
import { handleInbound } from "../assistant.ts";

const P = (rupees: number) => Math.round(rupees * 100);
const U = { partner: "u_demo_partner", partner2: "u_demo_partner2", manager: "u_demo_manager", staff: "u_demo_staff", staff2: "u_demo_staff2", article: "u_demo_article" };
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function pan(r: Rng, type: string, initial: string): string {
  const three = Array.from({ length: 3 }, () => r.pick([..."ABCDEFGHJKLMNPRSTUVWXY"])).join("");
  return `${three}${type}${initial.toUpperCase()}${r.digits(4)}${r.pick([...LETTERS])}`;
}
export const gstinFor = (state: string, p: string) => {
  const first = `${state}${p}1Z`;
  return `${first}${gstinCheckChar(first)}`;
};

interface ClientSeed {
  name: string;
  kind: string;
  contact: string;
  services: string[];
  fee: number;
  filing?: string;
  states?: string[];
  audit?: boolean;
  assignee: string;
  lang?: string;
}

const CLIENTS: ClientSeed[] = [
  { name: "Shreeji Textiles", kind: "proprietorship", contact: "Mahesh Patel", services: ["gst", "tds", "itr", "accounts"], fee: 6000, assignee: U.staff, lang: "gu" },
  { name: "Patel Agro Industries Pvt Ltd", kind: "company", contact: "Haresh Patel", services: ["gst", "tds", "roc", "tax_audit", "advance_tax", "itr", "gstr9"], fee: 25000, assignee: U.manager },
  { name: "Kothari Pharma Distributors", kind: "partnership", contact: "Nilesh Kothari", services: ["gst", "tds", "itr"], fee: 15000, states: ["24", "27"], audit: true, assignee: U.staff2 },
  { name: "Sabarmati Packaging LLP", kind: "llp", contact: "Ketan Shah", services: ["gst", "tds", "roc", "itr"], fee: 12000, assignee: U.staff },
  { name: "Navrang Interiors", kind: "proprietorship", contact: "Bhavin Soni", services: ["gst", "itr"], fee: 3500, filing: "qrmp", assignee: U.article },
  { name: "Dr Hetal Joshi", kind: "individual", contact: "Hetal Joshi", services: ["itr", "advance_tax"], fee: 2000, assignee: U.staff2 },
  { name: "Amdavad Spice Traders", kind: "partnership", contact: "Imran Vohra", services: ["gst", "itr"], fee: 5000, assignee: U.article },
  { name: "Riya Mehta", kind: "individual", contact: "Riya Mehta", services: ["itr"], fee: 0, assignee: U.article },
  { name: "Gujarat Steel Fabricators Pvt Ltd", kind: "company", contact: "Rajesh Mistry", services: ["gst", "tds", "roc", "tax_audit", "advance_tax", "itr", "gstr9"], fee: 30000, assignee: U.manager },
  { name: "Shah & Sons Jewellers", kind: "partnership", contact: "Deepak Shah", services: ["gst", "tds", "tax_audit", "itr"], fee: 18000, audit: true, assignee: U.staff },
  { name: "Kalpana Desai", kind: "individual", contact: "Kalpana Desai", services: ["itr", "advance_tax"], fee: 0, assignee: U.staff2 },
  { name: "Vastrapur Dental Care", kind: "proprietorship", contact: "Dr Parth Rana", services: ["itr", "tds"], fee: 2500, assignee: U.article },
  { name: "Sunrise Solar Systems Pvt Ltd", kind: "company", contact: "Amit Chauhan", services: ["gst", "tds", "roc", "advance_tax", "itr"], fee: 20000, states: ["24", "29"], assignee: U.manager },
  { name: "Maniar Ceramics", kind: "proprietorship", contact: "Yusuf Maniar", services: ["gst", "itr"], fee: 3000, filing: "qrmp", assignee: U.article },
  { name: "Parekh Family Trust", kind: "trust", contact: "Sunil Parekh", services: ["itr"], fee: 4000, assignee: U.staff2 },
  { name: "Bhavsar Printing Press", kind: "proprietorship", contact: "Jayesh Bhavsar", services: ["gst", "itr"], fee: 4000, assignee: U.staff },
  { name: "Trivedi HUF", kind: "huf", contact: "Mukesh Trivedi", services: ["itr"], fee: 0, assignee: U.article },
  { name: "Narmada Logistics LLP", kind: "llp", contact: "Paresh Bhatt", services: ["gst", "tds", "roc", "itr"], fee: 14000, assignee: U.staff2 },
  { name: "Om Sai Electricals", kind: "proprietorship", contact: "Sanjay Prajapati", services: ["gst", "itr"], fee: 3000, filing: "qrmp", assignee: U.article },
  { name: "Ankit Shah", kind: "individual", contact: "Ankit Shah", services: ["itr", "advance_tax"], fee: 0, assignee: U.staff },
  { name: "Saurashtra Foods Pvt Ltd", kind: "company", contact: "Vipul Jadeja", services: ["gst", "tds", "roc", "tax_audit", "advance_tax", "itr", "gstr9"], fee: 28000, assignee: U.manager },
  { name: "Krishna Auto Parts", kind: "proprietorship", contact: "Hitesh Panchal", services: ["gst", "tds", "itr"], fee: 5500, assignee: U.staff },
  { name: "Mehul Thakkar", kind: "individual", contact: "Mehul Thakkar", services: ["itr"], fee: 0, assignee: U.staff2 },
  { name: "Royal Tiles & Sanitary", kind: "partnership", contact: "Kiran Ghelani", services: ["gst", "itr"], fee: 6500, assignee: U.staff },
];

const TYPE: Record<string, string> = { individual: "P", proprietorship: "P", company: "C", partnership: "F", llp: "F", trust: "T", huf: "H" };

interface Bill {
  supplier: string;
  state: string;
  item: string;
  hsn: string;
  qty: number;
  rate: number;
  tax: number;
  /** What goes wrong with it, for the demo. */
  flaw?: "gstin" | "sum" | "duplicate" | "place" | "missing2b" | "differs2b";
}

const BILLS: Bill[] = [
  { supplier: "Surat Fabrics Pvt Ltd", state: "24", item: "Cotton poplin fabric", hsn: "5208", qty: 1200, rate: 95, tax: 5 },
  { supplier: "Surat Fabrics Pvt Ltd", state: "24", item: "Rayon printed fabric", hsn: "5408", qty: 800, rate: 120, tax: 5 },
  { supplier: "Tiruppur Knits", state: "33", item: "Cotton knitted fabric", hsn: "6006", qty: 600, rate: 180, tax: 5 },
  { supplier: "Bhiwandi Yarn Traders", state: "27", item: "Polyester yarn", hsn: "5402", qty: 400, rate: 210, tax: 5, flaw: "differs2b" },
  { supplier: "Jetpur Prints", state: "24", item: "Dyeing and printing job work", hsn: "9988", qty: 1, rate: 38000, tax: 5 },
  { supplier: "Ahmedabad Packaging Co", state: "24", item: "Corrugated boxes", hsn: "4819", qty: 500, rate: 28, tax: 18 },
  { supplier: "Gujarat Roadways Transport", state: "24", item: "Freight (GTA)", hsn: "9965", qty: 1, rate: 14500, tax: 5, flaw: "missing2b" },
  { supplier: "Ahmedabad Packaging Co", state: "24", item: "Poly bags", hsn: "3923", qty: 2000, rate: 4, tax: 18 },
  { supplier: "Jaipur Block Prints", state: "08", item: "Hand block printed fabric", hsn: "5208", qty: 300, rate: 260, tax: 5 },
  { supplier: "Narol Processors", state: "24", item: "Fabric processing job work", hsn: "9988", qty: 1, rate: 26500, tax: 5, flaw: "gstin" },
  { supplier: "Mumbai Trims & Buttons", state: "27", item: "Buttons and zips", hsn: "9606", qty: 5000, rate: 3, tax: 18, flaw: "place" },
  { supplier: "Kalupur Office Supplies", state: "24", item: "Stationery", hsn: "4820", qty: 1, rate: 4200, tax: 18, flaw: "sum" },
  { supplier: "Surat Fabrics Pvt Ltd", state: "24", item: "Cotton poplin fabric", hsn: "5208", qty: 1200, rate: 95, tax: 5, flaw: "duplicate" },
  { supplier: "Vatva Chemicals", state: "24", item: "Textile auxiliaries", hsn: "3809", qty: 120, rate: 340, tax: 18 },
];

const BUYERS: [string, string][] = [
  ["Rathi Garments", "24"],
  ["Kapadia Fashions", "24"],
  ["Mumbai Style House", "27"],
  ["Delhi Ethnic Wear", "07"],
  ["Lal Darwaja Cloth Store", "24"],
  ["Pune Apparels", "27"],
];

const inr = (paise: number) => (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function billText(o: { seller: string; sellerGstin: string; sellerCity: string; buyer: string; buyerGstin: string; number: string; date: string; item: string; hsn: string; qty: number; rate: number; tax: number; igst: boolean; totalOverride?: number }): { text: string; taxable: number; cgst: number; sgst: number; igst: number; total: number } {
  const taxable = P(o.qty * o.rate);
  const t = Math.round((taxable * o.tax) / 100);
  const cgst = o.igst ? 0 : Math.round(t / 2);
  const sgst = o.igst ? 0 : t - cgst;
  const igst = o.igst ? t : 0;
  const total = o.totalOverride ?? taxable + t;
  const lines = [
    "TAX INVOICE",
    `Sold by: ${o.seller}`,
    o.sellerCity,
    `GSTIN: ${o.sellerGstin}`,
    "",
    `Bill to: ${o.buyer}`,
    `GSTIN: ${o.buyerGstin}`,
    "",
    `Invoice No: ${o.number}`,
    `Invoice Date: ${dmy(o.date)}`,
    "",
    "Description                          HSN      Qty        Rate         Value",
    `${o.item.padEnd(36)} ${o.hsn.padEnd(8)} ${String(o.qty).padStart(5)} ${inr(P(o.rate)).padStart(11)} ${inr(taxable).padStart(13)}`,
    "",
    `Taxable value: ${inr(taxable)}`,
    ...(o.igst ? [`IGST @ ${o.tax}%: ${inr(igst)}`] : [`CGST @ ${o.tax / 2}%: ${inr(cgst)}`, `SGST @ ${o.tax / 2}%: ${inr(sgst)}`]),
    `Invoice total: ${inr(total)}`,
    "",
    "Goods once sold will not be taken back. Subject to local jurisdiction.",
  ];
  return { text: lines.join("\n"), taxable, cgst, sgst, igst, total };
}

const CITY: Record<string, string> = { "24": "Gujarat", "33": "Tiruppur, Tamil Nadu", "27": "Maharashtra", "08": "Jaipur, Rajasthan", "07": "New Delhi", "29": "Bengaluru, Karnataka" };

export async function seedCa(env: Env): Promise<void> {
  const r = rng(20_261_024);
  const now = nowOf(env);
  const today = now.date;
  const b = new Batch();
  const num = new Numberer();
  // Last month: its GSTR-2B is out, so the month-end can be reconciled.
  const period = prevMonth(today.slice(0, 7));

  const firmPan = pan(r, "F", "M");
  await setSetting(env.DB, "business", {
    legal_name: "Mehra Rao & Associates, Chartered Accountants",
    phone: "+919000000200",
    email: "office@mehrarao.example",
    address: "402, Vasant Vihar Chambers, CG Road, Ahmedabad 380009",
    city: "Ahmedabad",
    gstin: gstinFor("24", firmPan),
    upi: "mehrarao.demo@examplebank",
    website: "",
    review_link: "",
  });
  await setSetting(env.DB, "ai", { modes: { documents: "assisted", reminders: "assisted" } });
  await setSetting(env.DB, "firm", { signoff: true });

  // Clients
  const clients = CLIENTS.map((c, i) => {
    const p = pan(r, TYPE[c.kind]!, c.kind === "individual" || c.kind === "proprietorship" ? c.contact.split(" ").pop()![0]! : c.name[0]!);
    const gstins = c.services.includes("gst") ? (c.states ?? ["24"]).map((s, k) => ({ gstin: gstinFor(s, p), trade_name: k === 0 ? c.name : `${c.name} (${CITY[s]?.split(", ").pop()})`, filing: c.filing ?? "monthly" })) : [];
    const id = b.add(
      "client",
      {
        code: num.next("C"),
        name: c.name,
        kind: c.kind,
        pan: p,
        gstins,
        tan: c.services.includes("tds") ? `AHM${c.name[0]}${r.digits(5)}${r.pick([...LETTERS])}` : "",
        cin: c.kind === "company" ? `U${r.digits(5)}GJ20${r.int(10, 22)}PTC${r.digits(6)}` : c.kind === "llp" ? `AA${r.pick([...LETTERS])}-${r.digits(4)}` : "",
        contact: c.contact,
        phone: `+9190000${String(20_001 + i).padStart(5, "0")}`,
        email: `${c.contact.split(" ")[0]!.toLowerCase()}@${c.name.toLowerCase().replace(/[^a-z]+/g, "").slice(0, 14)}.example`,
        language: c.lang ?? r.pick(["en", "en", "gu", "hi"]),
        services: c.services,
        audit: c.audit === true,
        fee: c.fee ? P(c.fee) : null,
        assignee: c.assignee,
        group: c.name.startsWith("Patel") ? "Patel group" : "",
        address: `${r.int(2, 90)}, ${r.pick(["Navrangpura", "Naroda GIDC", "Vatva GIDC", "Paldi", "Bopal", "Maninagar", "Satellite", "Odhav", "Ellisbridge", "Prahlad Nagar"])}, Ahmedabad`,
        portal_key: Math.random().toString(36).slice(2, 14),
        status: "active",
      },
      { at: stamp(addDays(today, -r.int(120, 1400))) },
    );
    return { id, ...c, pan: p, gstins, phone: `+9190000${String(20_001 + i).padStart(5, "0")}` };
  });
  const shreeji = clients[0]!;
  const own = shreeji.gstins[0]!.gstin;

  // Compliance: three months back to two ahead, with what's been done
  const startYm = addMonths(`${today.slice(0, 7)}-01`, -3).slice(0, 7);
  const items = clients.flatMap((c) => dueBetween({ id: c.id, name: c.name, kind: c.kind, services: c.services, gstins: c.gstins, audit: c.audit, assignee: c.assignee }, startYm, 6).map((d) => ({ d, c })));
  // A few items still open after their due date, as in any real firm.
  const overdue = new Set(items.filter(({ d }) => d.due < today && d.due >= addDays(today, -12)).filter(() => r.chance(0.12)).slice(0, 4).map(({ d }) => d.id));
  for (const { d, c } of items) {
    let status = "pending";
    let filed_on = "";
    let ack = "";
    let reviewed = "";
    if (d.due < today) {
      if (overdue.has(d.id)) status = r.pick(["in_progress", "waiting"]);
      else {
        status = "filed";
        const late = r.chance(0.08);
        filed_on = late ? addDays(d.due, r.int(1, 6)) : addDays(d.due, -r.int(0, 6));
        if (filed_on > today) filed_on = today;
        reviewed = r.pick([U.partner, U.partner2]);
        ack = d.form.startsWith("GST") || d.form.startsWith("PMT") || d.form.startsWith("IFF") ? `AA${(d.gstin ?? "24").slice(0, 2)}${filed_on.slice(5, 7)}${filed_on.slice(2, 4)}${r.digits(7)}${r.pick([..."0123456789ABCDEFGHJK"])}` : r.digits(15);
      }
    } else if (d.due <= addDays(today, 7)) {
      status = r.weighted([["pending", 22], ["waiting", 25], ["in_progress", 25], ["review", 16], ["approved", 12]]);
      if (status === "approved") reviewed = U.partner;
    } else status = r.weighted([["pending", 85], ["in_progress", 10], ["waiting", 5]]);
    if (c.id === clients[0]!.id && d.form === "GSTR-3B" && d.due >= today) {
      status = "review";
      filed_on = "";
      ack = "";
      reviewed = "";
    }
    b.add("compliance", { client_id: c.id, client_name: c.name, form: d.form, service: d.service, period: d.period, gstin: d.gstin ?? "", due: d.due, assignee: c.assignee, status, filed_on, ack, reviewed_by: reviewed }, { id: d.id });
  }

  // Documents for other clients for last month (no files: entered by staff)
  const kinds: [string, number][] = [["purchase_bill", 6], ["sales_invoice", 4], ["expense", 1], ["bank_statement", 1]];
  for (const c of clients.slice(1).filter((x) => x.gstins.length).slice(0, 9)) {
    const n = r.int(3, 9);
    const docs: DocLike[] = [];
    for (let i = 0; i < n; i++) {
      const kind = r.weighted(kinds);
      const isBill = kind !== "bank_statement";
      const state = r.weighted([["24", 7], ["27", 2], ["08", 1]]);
      const taxable = P(r.int(8, 240) * 500);
      const rate = r.pick([5, 18, 18, 12]);
      const tax = Math.round((taxable * rate) / 100);
      const same = state === "24";
      const date = addDays(`${period}-01`, r.int(0, 27));
      const party = r.pick(["Ambica Traders", "Shiv Shakti Enterprises", "Jalaram Steel", "Bharat Electricals", "Mahavir Logistics", "Navkar Chemicals", "Patel Brothers", "Kutch Salt Works", "Rajkot Engineering"]);
      const gstin = isBill ? gstinFor(state, pan(r, "F", party[0]!)) : "";
      const doc = {
        client_id: c.id,
        client_name: c.name,
        period,
        filename: isBill ? `${party.toLowerCase().replace(/[^a-z]+/g, "-")}-${r.digits(4)}.pdf` : `bank-statement-${period}.pdf`,
        source: r.weighted([["whatsapp", 5], ["upload", 3], ["email", 1], ["staff", 1]]),
        kind,
        party: isBill ? party : "",
        gstin,
        number: isBill ? `${party.slice(0, 2).toUpperCase()}/${r.digits(3)}` : "",
        date: isBill ? date : "",
        taxable: isBill ? taxable : null,
        cgst: isBill && same ? Math.round(tax / 2) : isBill ? 0 : null,
        sgst: isBill && same ? tax - Math.round(tax / 2) : isBill ? 0 : null,
        igst: isBill && !same ? tax : isBill ? 0 : null,
        total: isBill ? taxable + tax : null,
        confidence: 0.92,
        read_by: "staff",
        status: r.chance(0.85) ? "accepted" : "needs_review",
      };
      const id = `doc_${r.digits(12)}`;
      const like: DocLike = { id, ...doc, cess: 0, status: doc.status };
      b.add("doc", { ...doc, checks: docChecks(like, { own: c.gstins.map((g) => g.gstin), period, others: docs }) }, { id, at: stamp(addDays(`${period}-01`, r.int(28, 40)) > today ? today : addDays(`${period}-01`, r.int(28, 40))) });
      docs.push(like);
    }
  }

  // Fee invoices: retainers billed on the 1st of each month, 18% GST
  const months = [addMonths(`${today.slice(0, 7)}-01`, -2), addMonths(`${today.slice(0, 7)}-01`, -1), `${today.slice(0, 7)}-01`];
  for (const [mi, m] of months.entries()) {
    for (const c of clients.filter((x) => x.fee)) {
      const items = [{ desc: `Professional fees for ${formatMonth(m.slice(0, 7))}: ${c.services.includes("gst") ? "GST returns, " : ""}${c.services.includes("tds") ? "TDS, " : ""}accounts and advisory`, hsn: "998222", qty: 1, rate: P(c.fee), tax: 18 }];
      const total = invoiceTotals(items).total;
      const paid = mi === 0 ? r.chance(0.9) : mi === 1 ? r.chance(0.6) : r.chance(0.15);
      const id = b.add(
        "invoice",
        { number: num.next("INV", m), party_entity: "client", party_id: c.id, party_name: c.name, party_phone: c.phone, party_gstin: c.gstins[0]?.gstin ?? "", link_id: "", date: m, due_date: addDays(m, 10), items, discount: 0, paid: paid ? total : 0, status: paid ? "paid" : "issued" },
        { at: stamp(m, "10:30") },
      );
      if (paid) {
        const day = addDays(m, r.int(3, 18)) > today ? today : addDays(m, r.int(3, 18));
        b.add("payment", { receipt: num.next("RCT", day), invoice_id: id, party_id: c.id, party_name: c.name, date: day, amount: total, mode: r.weighted([["bank", 6], ["upi", 3], ["cheque", 1]]), reference: r.digits(12) }, { at: stamp(day, "15:00") });
      }
    }
  }

  // Notices, with the summaries the rules make
  const noticeTexts: { client: number; authority: string; text: string; issued: number; assignee: string; status: string }[] = [
    {
      client: 1,
      authority: "gst",
      issued: -8,
      assignee: U.manager,
      status: "drafting",
      text: `FORM GST ASMT-10 [See rule 99(1)]\nReference No.: ZD24${r.digits(11)}  Date: ${dmy(addDays(today, -8))}\nTo: Patel Agro Industries Pvt Ltd, GSTIN: ${clients[1]!.gstins[0]!.gstin}\nTax period: April 2025 to March 2026 (FY 2025-26)\nNotice for intimating discrepancies in the return after scrutiny.\nDuring scrutiny of the returns for FY 2025-26, the following discrepancies were noticed:\n1. Excess input tax credit of Rs. 1,84,320 claimed in GSTR-3B compared with the credit available in GSTR-2B.\n2. Difference of Rs. 2,10,000 between outward supplies reported in GSTR-1 and GSTR-3B.\nYou are directed to explain the reasons for these discrepancies by ${dmy(addDays(today, 7))}. If no explanation is received by then, it will be presumed that you have nothing to say and proceedings may be started under section 73 without further notice.`,
    },
    {
      client: 5,
      authority: "income_tax",
      issued: -5,
      assignee: U.staff2,
      status: "open",
      text: `Intimation under section 143(1)(a) of the Income-tax Act, 1961\nPAN: ${clients[5]!.pan}  Assessment Year 2026-27\nName: Dr Hetal Joshi\nOn processing your return, the following adjustment is proposed: disallowance of the deduction of Rs. 25,000 claimed under section 80D, as the premium receipt does not match the policy details.\nThis results in additional tax payable of Rs. 7,800.\nYou may respond to the proposed adjustment within 30 days from the date of this communication on the e-filing portal.`,
    },
    {
      client: 2,
      authority: "gst",
      issued: -12,
      assignee: U.partner,
      status: "open",
      text: `FORM GST DRC-01A\nIntimation of tax ascertained as being payable under section 73(5)\nGSTIN: ${clients[2]!.gstins[0]!.gstin}  Name: Kothari Pharma Distributors\nTax period: FY 2023-24\nTax ascertained as payable: Rs. 3,42,600 (CGST Rs. 1,71,300, SGST Rs. 1,71,300), with interest under section 50.\nGrounds: input tax credit availed on invoices of suppliers whose registration was cancelled with retrospective effect.\nYou are advised to pay the tax ascertained above along with interest on or before ${dmy(addDays(today, 18))}, failing which a show cause notice will be issued.`,
    },
  ];
  for (const n of noticeTexts) {
    const c = clients[n.client]!;
    const s = noticeSummary(n.text, today);
    b.add("notice", {
      client_id: c.id,
      client_name: c.name,
      authority: n.authority,
      form: s.form,
      ref_no: /Reference No\.:\s*(\S+)/.exec(n.text)?.[1] ?? "",
      period: s.period,
      issued_on: addDays(today, n.issued),
      due_on: s.reply_by ?? addDays(today, 15),
      demand: s.demand,
      text: n.text,
      summary: { ...s, by: "rules", at: new Date().toISOString() },
      assignee: n.assignee,
      status: n.status,
    });
  }

  // DSCs: two expiring soon, one lapsed
  const dsc: [number, string, number, string][] = [
    [1, "Haresh Patel", 22, "with_firm"],
    [1, "Meena Patel", 410, "with_firm"],
    [8, "Rajesh Mistry", 9, "with_client"],
    [8, "Kunal Mistry", 300, "with_firm"],
    [12, "Amit Chauhan", 520, "with_firm"],
    [20, "Vipul Jadeja", -4, "with_firm"],
    [3, "Ketan Shah", 190, "with_client"],
    [17, "Paresh Bhatt", 640, "with_firm"],
  ];
  for (const [ci, holder, days, location] of dsc) {
    const c = clients[ci]!;
    b.add("dsc", { client_id: c.id, client_name: c.name, holder, kind: "class3", provider: r.pick(["emudhra", "capricorn", "vsign", "pantasign"]), issued_on: addDays(today, days - 730), expires_on: addDays(today, days), location });
  }

  // Tasks
  const tasks: [number, string, number, string, string, string][] = [
    [1, "Reply to ASMT-10 for FY 2025-26", 6, U.manager, "doing", "high"],
    [1, "Tax audit: fixed asset register and depreciation schedule", 12, U.staff, "todo", "normal"],
    [2, "Reconcile ITC from cancelled suppliers (DRC-01A)", 10, U.partner, "doing", "high"],
    [0, `Collect ${formatMonth(period)} bank statement`, 2, U.article, "waiting", "normal"],
    [8, "Balance sheet finalisation", 20, U.manager, "doing", "normal"],
    [20, "GSTR-9 working for FY 2025-26", 25, U.staff2, "todo", "normal"],
    [9, "Stock statement for the bank", 4, U.staff, "review", "normal"],
    [12, "Advance tax estimate for the third instalment", 14, U.manager, "todo", "normal"],
    [5, "Reply to 143(1)(a) with the 80D receipts", 9, U.staff2, "todo", "high"],
    [3, "LLP Form 8 working papers", 30, U.article, "todo", "low"],
    [17, "TDS return corrections (Q2)", 3, U.staff2, "review", "normal"],
    [0, "Book-keeping entries for last month", 5, U.article, "doing", "normal"],
  ];
  for (const [ci, title, due, who, status, priority] of tasks) {
    const c = clients[ci]!;
    b.add("task", { title, parent_entity: "client", parent_id: c.id, parent_name: c.name, due: addDays(today, due), assignee: who, priority, status, details: "", checklist: [] });
  }

  // Timesheets for the last four weeks
  const work = ["GST return preparation", "Bank reconciliation", "Client call", "Book-keeping", "TDS working", "Notice reply drafting", "Audit fieldwork", "ITR preparation", "Reconciling GSTR-2B"];
  for (let i = 0; i < 70; i++) {
    const day = addDays(today, -r.int(0, 27));
    if (new Date(`${day}T00:00:00Z`).getUTCDay() === 0) continue;
    const c = r.pick(clients.slice(0, 22));
    b.add("timesheet", { client_id: c.id, client_name: c.name, user_id: r.pick([U.manager, U.staff, U.staff2, U.article, U.partner]), date: day, minutes: r.pick([30, 45, 60, 90, 120, 150, 180, 240]), note: r.pick(work) });
  }

  await b.save(env.DB);
  await num.save(env.DB);

  await seedUsers(env.DB, [
    { role: "partner", name: "CA Kavita Mehra", email: "kavita@mehrarao.example", phone: "+919000000201" },
    { role: "manager", name: "Rohan Shah", email: "rohan@mehrarao.example", phone: "+919000000203" },
    { role: "staff", name: "Neha Patel", email: "neha@mehrarao.example", phone: "+919000000204" },
    { role: "article", name: "Arjun Desai", email: "arjun@mehrarao.example", phone: "+919000000206" },
    { role: "partner", name: "CA Vikram Rao", email: "vikram@mehrarao.example", phone: "+919000000202" },
    { role: "staff", name: "Jignesh Trivedi", email: "jignesh@mehrarao.example", phone: "+919000000205" },
  ]);

  // Shreeji Textiles: last month's bills as real files, read by the pipeline
  if (!env.FILES) return;
  const twobEntries: Record<string, unknown>[] = [];
  const supplierPans: Record<string, string> = {};
  for (const [i, bill] of BILLS.entries()) {
    supplierPans[bill.supplier] ??= pan(r, bill.supplier.includes("Pvt") ? "C" : "F", bill.supplier[0]!);
    const real = gstinFor(bill.state, supplierPans[bill.supplier]!);
    // A typo in the last character: the check digit catches it, and GSTR-2B has the right one.
    const gstin = bill.flaw === "gstin" ? `${real.slice(0, 14)}${real[14] === "A" ? "B" : "A"}` : real;
    const date = addDays(`${period}-01`, Math.min(27, 2 + i * 2));
    const number = bill.flaw === "duplicate" ? "SF/26-27/0412" : `${bill.supplier.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).map((w) => w[0]).join("").slice(0, 3).toUpperCase()}/${r.int(100, 999)}`;
    const interstate = bill.state !== "24";
    const chargedIgst = bill.flaw === "place" ? false : interstate;
    const base = billText({ seller: bill.supplier, sellerGstin: gstin, sellerCity: CITY[bill.state] ?? "", buyer: shreeji.name, buyerGstin: own, number: i === 0 ? "SF/26-27/0412" : number, date, item: bill.item, hsn: bill.hsn, qty: bill.qty, rate: bill.rate, tax: bill.tax, igst: chargedIgst });
    const t = bill.flaw === "sum" ? billText({ seller: bill.supplier, sellerGstin: gstin, sellerCity: CITY[bill.state] ?? "", buyer: shreeji.name, buyerGstin: own, number, date, item: bill.item, hsn: bill.hsn, qty: bill.qty, rate: bill.rate, tax: bill.tax, igst: chargedIgst, totalOverride: base.total + P(450) }) : base;
    const file = await saveFile(env, { name: `${bill.supplier.toLowerCase().replace(/[^a-z]+/g, "-")}-${i + 1}.txt`, type: "text/plain", bytes: new TextEncoder().encode(t.text), entity: "doc" });
    const doc = await createRec(env.DB, "doc", { client_id: shreeji.id, client_name: shreeji.name, period, filename: file.name, file_id: file.id, source: i % 3 === 0 ? "upload" : "whatsapp", status: "new" }, { user: null });
    await attachFile(env, file.id, "doc", doc.id);
    await readDocument(env, doc.id, null);
    if (!bill.flaw || bill.flaw === "missing2b" || bill.flaw === "differs2b") await updateRec(env.DB, "doc", doc.id, { status: "accepted" }, { quiet: true });
    if (bill.flaw !== "missing2b" && bill.flaw !== "duplicate") {
      const tax = bill.flaw === "differs2b" ? Math.round(t.igst * 0.8) : 0;
      twobEntries.push({
        ctin: real,
        trdnm: bill.supplier,
        inv: [{ inum: i === 0 ? "SF/26-27/0412" : number, dt: dmy(date).replace(/\//g, "-"), val: (t.total - (tax ? t.igst - tax : 0)) / 100, txval: t.taxable / 100, igst: (tax || t.igst) / 100, cgst: t.cgst / 100, sgst: t.sgst / 100, cess: 0, itcavl: "Y", rev: "N" }],
      });
    }
  }
  // One bill the client hasn't sent yet, but the supplier has filed.
  const missingPan = pan(r, "F", "A");
  twobEntries.push({ ctin: gstinFor("24", missingPan), trdnm: "Asarwa Thread House", inv: [{ inum: "ATH/227", dt: dmy(addDays(`${period}-01`, 18)).replace(/\//g, "-"), val: 23100, txval: 22000, cgst: 550, sgst: 550, igst: 0, cess: 0, itcavl: "Y", rev: "N" }] });
  const json = { data: { gstin: own, rtnprd: `${period.slice(5, 7)}${period.slice(0, 4)}`, docdata: { b2b: twobEntries } } };
  const parsed = parse2b(json);
  await createRec(env.DB, "gstr2b", { client_id: shreeji.id, period, gstin: own, filename: `GSTR2B_${own}_${period.slice(5, 7)}${period.slice(0, 4)}.json`, entries: parsed.entries }, { user: U.staff });

  // Sales invoices Shreeji issued
  for (const [i, [buyer, state]] of BUYERS.entries()) {
    const buyerGstin = gstinFor(state, pan(r, "F", buyer[0]!));
    const date = addDays(`${period}-01`, 3 + i * 4);
    const t = billText({ seller: shreeji.name, sellerGstin: own, sellerCity: "Ahmedabad, Gujarat", buyer, buyerGstin, number: `ST/${period.slice(2, 4)}-${String(Number(period.slice(2, 4)) + 1)}/${String(181 + i).padStart(4, "0")}`, date, item: r.pick(["Printed cotton sarees", "Dress material", "Cotton kurta fabric", "Rayon fabric"]), hsn: "5208", qty: r.int(150, 900), rate: r.pick([140, 165, 210, 240]), tax: 5, igst: state !== "24" });
    const file = await saveFile(env, { name: `sales-invoice-${181 + i}.txt`, type: "text/plain", bytes: new TextEncoder().encode(t.text), entity: "doc" });
    const doc = await createRec(env.DB, "doc", { client_id: shreeji.id, client_name: shreeji.name, period, filename: file.name, file_id: file.id, source: "upload", status: "new" }, { user: null });
    await attachFile(env, file.id, "doc", doc.id);
    await readDocument(env, doc.id, null);
    await updateRec(env.DB, "doc", doc.id, { status: "accepted" }, { quiet: true });
  }
  // The bank statement
  const stmt = `STATEMENT OF ACCOUNT\nShreeji Textiles, current account ending 4471\nPeriod: ${dmy(`${period}-01`)} to ${dmy(lastDayOfMonth(period))}\nOpening balance: 4,12,880.00\n...\nClosing balance: 3,96,214.50\n`;
  const sf = await saveFile(env, { name: `bank-statement-${period}.txt`, type: "text/plain", bytes: new TextEncoder().encode(stmt), entity: "doc" });
  const sd = await createRec(env.DB, "doc", { client_id: shreeji.id, client_name: shreeji.name, period, filename: sf.name, file_id: sf.id, source: "email", status: "new" }, { user: null });
  await attachFile(env, sf.id, "doc", sd.id);
  await readDocument(env, sd.id, null);
  await updateRec(env.DB, "doc", sd.id, { status: "accepted" }, { quiet: true });
}

/** Text bills a client can "send" in the simulator. */
export function sampleBill(seller = "Maninagar Hardware Mart", buyer = "Shreeji Textiles", buyerGstin = "", date = new Date().toISOString().slice(0, 10)): string {
  const r = rng(Date.now() % 100000);
  const g = gstinFor("24", pan(r, "F", seller[0]!));
  return billText({ seller, sellerGstin: g, sellerCity: "Ahmedabad, Gujarat", buyer, buyerGstin, number: `MHM/${r.int(100, 999)}`, date, item: "Shelving and racks", hsn: "9403", qty: 6, rate: 3850, tax: 18, igst: false }).text;
}

export const CA_CHATS = (shreejiPhone: string) => [
  { phone: shreejiPhone, name: "Mahesh Patel", text: "", file: true },
  { phone: "+919000020003", name: "Nilesh Kothari", text: "Namaste. Is the GSTR-3B for last month filed? And what do we need to do about the DRC-01A?" },
];

/** The sample chats: last month's bills from Shreeji Textiles, read like any client's, and a question. */
export async function caChats(env: Env): Promise<void> {
  const [bills, question] = CA_CHATS("+919000020001");
  const shreeji = await env.DB.prepare("SELECT json_extract(data, '$.gstins[0].gstin') AS g FROM records WHERE entity = 'client' AND json_extract(data, '$.phone') = ?").bind(bills!.phone).first<{ g: string }>();
  for (const [i, seller] of ["Maninagar Hardware Mart", "Kankaria Electric Works"].entries()) {
    // Recent bills, kept in this month so they never join last month's showcase register (on the 1st, "yesterday" is last month).
    const day = addDays(todayOf(env), -1 - i);
    const first = `${todayOf(env).slice(0, 7)}-01`;
    const text = sampleBill(seller, "Shreeji Textiles", shreeji?.g ?? "", day < first ? first : day);
    await handleInbound(env, { phone: bills!.phone, name: bills!.name, kind: "document", text: "", bytes: new TextEncoder().encode(text).buffer as ArrayBuffer, mime: "text/plain", filename: `bill-${i + 1}-${seller.toLowerCase().replace(/[^a-z]+/g, "-")}.txt` });
  }
  await handleInbound(env, { phone: question!.phone, name: question!.name, kind: "text", text: question!.text });
}
