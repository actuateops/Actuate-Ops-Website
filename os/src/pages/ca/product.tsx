// CA OS in the app: the firm's pages, the client portal, the Firm settings
// tab, set-up step, data lists, help, the WhatsApp simulator's examples
// (one sends a made-up supplier bill), clients as the people invoices are
// for, where its records open and its AI task names.

import { lazy } from "react";
import { gstinCheckChar } from "../../../shared/gst.ts";
import { page } from "../../app/page.tsx";
import type { UiProduct } from "../../app/registry.ts";
import { caRoutes } from "./routes.tsx";

const PortalView = lazy(() => import("../public/PortalView.tsx").then((m) => ({ default: m.PortalView })));
const FirmTab = lazy(() => import("./FirmTab.tsx").then((m) => ({ default: m.FirmTab })));

/** A made-up supplier's tax invoice to the client, as a text file, for the simulator. */
function sampleBillText(buyer: string, gstin: string, today: string): string {
  const n = Math.floor(100 + Math.random() * 900);
  const qty = Math.floor(5 + Math.random() * 40);
  const rate = 450 + Math.floor(Math.random() * 30) * 25;
  const taxable = qty * rate;
  const tax = Math.round(taxable * 0.18 * 100) / 100;
  const inr = (v: number) => v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dmy = `${today.slice(8, 10)}/${today.slice(5, 7)}/${today.slice(0, 4)}`;
  // A made-up supplier with a well-formed GSTIN (state 24, Gujarat).
  const supplier = `24ABCFR1234K1Z`;
  return [
    "TAX INVOICE",
    "Sold by: Relief Road Stationers",
    "Ahmedabad, Gujarat",
    `GSTIN: ${supplier}${gstinCheckChar(supplier)}`,
    "",
    `Bill to: ${buyer}`,
    gstin ? `GSTIN: ${gstin}` : "",
    "",
    `Invoice No: RRS/${n}`,
    `Invoice Date: ${dmy}`,
    "",
    `Office stationery and printer cartridges   4820   ${qty}   ${inr(rate)}   ${inr(taxable)}`,
    "",
    `Taxable value: ${inr(taxable)}`,
    `CGST @ 9%: ${inr(tax / 2)}`,
    `SGST @ 9%: ${inr(tax / 2)}`,
    `Invoice total: ${inr(taxable + tax)}`,
  ].join("\n");
}

export const caUi: UiProduct = {
  id: "ca",
  routes: caRoutes,
  publicRoutes: [{ path: "/p/portal/:token", element: page(<PortalView />) }],
  settingsTabs: [{ id: "firm", label: "Firm", panel: (d) => page(<FirmTab d={d} />) }],
  setup: {
    text: "Import your clients from Excel or a CSV file with their PAN, GSTINs and services. Due dates for the next three months are added for each one.",
    links: [["/import/client", "Import clients"]],
  },
  exports: [
    ["client", "Clients"],
    ["compliance", "Compliance calendar"],
    ["doc", "Documents"],
    ["invoice", "Invoices"],
    ["payment", "Payments"],
    ["timesheet", "Timesheets"],
  ],
  imports: [
    ["client", "Clients"],
    ["dsc", "DSC register"],
  ],
  help: [
    ["Documents", "Clients send bills on WhatsApp or through their upload link. Each one is read, its GSTIN and sums are checked, and anything that fails a check waits in Documents for a person."],
    ["Compliance calendar", "Due dates for every client and service are added three months ahead. A partner signs each return off before it's marked filed."],
    ["GST month-end", "Pick a client and month to see the purchase and sales registers, upload GSTR-2B from the portal to match them, and export accepted bills to Tally."],
    ["Notices", "Paste a notice's text to get a summary with the demand, the reply date and next steps. A person always writes the reply."],
  ],
  presets: ({ today, about }) => [
    {
      text: "Sending this month's bills",
      file: () => {
        const buyer = about?.title || "Shreeji Textiles";
        const gstins = about?.data.gstins as { gstin: string }[] | undefined;
        return new File([sampleBillText(buyer, gstins?.[0]?.gstin ?? "", today)], "bill-relief-road-stationers.txt", { type: "text/plain" });
      },
    },
    { text: "When is my GSTR-3B due this month?" },
    { text: "Did you file last month's GSTR-1?" },
  ],
  outcomes: {
    document: "The file became a document, was read and checked.",
    unknown_sender: "The number isn't a client's, so it went to a person.",
  },
  billing: { party: "client" },
  links: {
    client: (id) => `/clients/${id}`,
    compliance: (_id, rec) => (rec?.day ? `/compliance?month=${rec.day.slice(0, 7)}` : "/compliance"),
    doc: (id) => `/documents/${id}`,
    notice: (id) => `/notices/${id}`,
    dsc: () => "/dsc",
  },
  aiTasks: { "ca.document": "Reading documents", "ca.notice": "Summarising notices" },
};
