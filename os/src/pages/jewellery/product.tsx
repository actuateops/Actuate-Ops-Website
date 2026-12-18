// Jewellery OS in the app: its pages (routes.tsx), the design approval page
// customers open from WhatsApp, the Studio settings tab, the set-up step,
// data lists, help, the WhatsApp simulator's examples and what it says
// after each outcome, Billing's "Jewellery sold" tab and wording, where its
// records open and its AI task names.

import { lazy } from "react";
import { page } from "../../app/page.tsx";
import type { UiProduct } from "../../app/registry.ts";
import { necklacePhotoFile } from "./art.tsx";
import { jewelleryRoutes } from "./routes.tsx";
import { ERP_UI } from "./erp/index.ts";

const ERP = {
  exports: ERP_UI.flatMap((m) => m.exports ?? []),
  imports: ERP_UI.flatMap((m) => m.imports ?? []),
  help: ERP_UI.flatMap((m) => m.help ?? []),
  settingsTabs: ERP_UI.flatMap((m) => m.settingsTabs ?? []),
  publicRoutes: ERP_UI.flatMap((m) => m.publicRoutes ?? []),
};
const erp = <K extends keyof typeof ERP>(k: K): (typeof ERP)[K] => ERP[k];

const ApprovalView = lazy(() => import("./ApprovalView.tsx").then((m) => ({ default: m.ApprovalView })));
const StudioTab = lazy(() => import("./StudioTab.tsx").then((m) => ({ default: m.StudioTab })));
const JewellerySoldTab = lazy(() => import("./Bills.tsx").then((m) => ({ default: m.JewellerySoldTab })));

export const jewelleryUi: UiProduct = {
  id: "jewellery",
  routes: jewelleryRoutes,
  publicRoutes: [{ path: "/p/approval/:token", element: page(<ApprovalView />) }, ...erp("publicRoutes")],
  settingsTabs: [{ id: "studio", label: "Studio", panel: (d) => page(<StudioTab d={d} />) }, ...erp("settingsTabs")],
  setup: {
    text: "Check the metals you sell, your making charges, hallmarking and hours, then import your catalogue and customers from Excel or a CSV file. Set today's rates on your first morning.",
    links: [
      ["/settings/studio", "Metals, making and hours"],
      ["/import/piece", "Import the catalogue"],
      ["/import/customer", "Import customers"],
    ],
  },
  exports: [
    ["customer", "Customers"],
    ["piece", "Catalogue"],
    ["order", "Custom orders"],
    ["repair", "Repairs"],
    ["sale", "Jewellery sold"],
    ["invoice", "Bills"],
    ["payment", "Payments"],
    ["oldgold", "Old gold"],
    ["plan", "Savings plans"],
    ["craftsman", "Craftsmen"],
    ["job", "Job work"],
    ["consultation", "Consultations"],
    ["enquiry", "Design enquiries"],
    ["rate", "Rates"],
    ...erp("exports"),
  ],
  imports: [
    ["piece", "Catalogue"],
    ["customer", "Customers"],
    ["craftsman", "Craftsmen"],
    ...erp("imports"),
  ],
  help: [
    ["Today's rates", "Set them each morning in Rates, from the board, before the first customer: every price, quote, bill and old gold valuation uses them. A move of more than 8% since the last rates asks you to check first, in case a digit slipped. Until they're set, Today says so and WhatsApp rate questions wait for a person."],
    ["The price calculator", "Price any piece at today's rate: metal, making, wastage, stones and hallmarking, with GST worked out line by line, exactly as the bill will. The same calculator prices bills and custom orders. Above ₹2 lakh it reminds you the bill needs the customer's PAN."],
    ["Catalogue and stock", "Each piece has its tag, weights, stones and HUID, and is priced at today's rate. Hold a piece for a customer, record where it is, and add photos; cost prices and margins are seen only by the owner and accounts. Stock by purity adds up the grams."],
    ["Custom orders and design approval", "An order runs from the brief to delivery, stage by stage. Send the CAD design from the order and the customer approves it, or asks for changes, on a link sent on WhatsApp; nothing is cast until they approve. The first payment locks today's rate; delivering the order bills its final weight at that rate."],
    ["Repairs", "Weigh the piece in, note the work and the price, and give a ready date. Marking it ready (with its weight out) tells the customer on WhatsApp; handing it back bills the quote as job work."],
    ["Craftsmen and the workshop", "Issue metal and stones to a craftsman for each job and receive the finished piece back by weight: anything lost beyond the wastage allowed stays on what they hold. The workshop shows craftsmen what to make next, with no prices anywhere."],
    ["Old gold and savings plans", "Value old gold at today's rate for the purity it tests at, less the melting deduction, then use it towards a bill or an order. Savings plans take a set amount each month; once every instalment is in, the studio's bonus is added and the plan is redeemed like a payment."],
    ["Bills", "Make a jewellery bill from Billing's Jewellery sold tab, a piece's page or a customer's page. Its page shows the PAN check (above ₹2 lakh) and how much more cash one bill can take before you issue it, and takes payments in money, old gold or a savings plan."],
    ...erp("help"),
    ["Who sees what", "Sales sees customers, the catalogue, orders, consultations and billing, never costs or craftsmen's rates. Craftsmen see the workshop and nothing about money. Accounts sees rates, billing, old gold, plans, craftsmen's balances, costs and reports."],
  ],
  presets: ({ nextDay }) => [
    { text: "What's the gold rate today?" },
    { text: "Can you make this in 18K?", file: necklacePhotoFile },
    { text: "Is my ring resized?" },
    { text: "I have about 25 g of old gold jewellery. What will I get for it?" },
    { text: "What will a 10 g 22K chain cost?" },
    { text: `Can I book a design consultation on ${nextDay}?` },
  ],
  outcomes: {
    rates: "It answered with today's rates, from the studio's board.",
    rates_pending: "Today's rates aren't set yet, so the question waits for a person.",
    price: "It priced the piece at today's rate, line by line.",
    price_ask: "It asked what piece and weight they mean before pricing it.",
    order_status: "It answered with where their custom order is.",
    repair_status: "It answered with where their repair is.",
    design: "A design enquiry was made from their words and photo, for a designer to pick up.",
    consult_offer: "It offered two free consultation times.",
    consult_book: "Their pick was drafted as a booking, to confirm in Needs a person.",
    consult_none: "No consultation times are free soon, so it went to a person.",
    oldgold: "It explained old gold exchange at today's rate.",
    ring: "It answered with ring sizes.",
    hallmark: "It explained hallmarks and HUIDs.",
    rules: "It explained the PAN and cash rules on large bills.",
    hours: "It answered with the studio's hours and address.",
    repair_info: "It explained how repairs work and how long they take.",
  },
  billing: {
    party: "customer",
    sub: "Bills and payments, including old gold and savings plans. Make jewellery bills from the Jewellery sold tab, priced at today's rate; New invoice is for anything else.",
    tabs: [{ id: "jewellery", label: "Jewellery sold", panel: page(<JewellerySoldTab />) }],
  },
  links: {
    customer: (id) => `/customers/${id}`,
    enquiry: (id) => `/customers?tab=enquiries&open=${id}`,
    piece: (id) => `/catalogue/${id}`,
    cost: (_id, rec) => (rec?.parent_id ? `/catalogue/${rec.parent_id}` : "/catalogue"),
    order: (id) => `/orders/${id}`,
    repair: (id) => `/repairs?open=${id}`,
    craftsman: (id) => `/craftsmen/${id}`,
    job: (_id, rec) => (rec?.parent_id ? `/craftsmen/${rec.parent_id}` : "/craftsmen"),
    oldgold: () => "/old-gold",
    plan: (id) => `/plans?open=${id}`,
    consultation: (id) => `/consultations?open=${id}`,
    rate: () => "/rates",
    sale: (_id, rec) => (rec?.parent_id ? `/bills/${rec.parent_id}` : "/billing?tab=jewellery"),
    ...Object.assign({}, ...ERP_UI.map((m) => m.links ?? {})),
  },
  aiTasks: { "jewellery.read": "Reading customers' WhatsApp messages", "jewellery.photo": "Reading photos of designs", ...Object.assign({}, ...ERP_UI.map((m) => m.aiTasks ?? {})) },
};
