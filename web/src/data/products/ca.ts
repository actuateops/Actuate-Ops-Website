// CA OS (/products/ca). What it does comes from the product itself
// (os/README.md, os/shared/products/ca/, os/worker/ca.ts and the shared rules
// in os/shared/compliance.ts, gst.ts, checks.ts, recon.ts and tally.ts).
// It runs as a demo for a made-up firm and isn't live with any business.
import type { Product, Shot } from "../products.ts";

const img = (name: string) => `/images/products/ca/${name}.webp`;

const SHOTS = {
  today: {
    src: img("today"),
    width: 1200,
    height: 750,
    title: "Today, in the back office",
    alt: "The Today screen of the CA OS back office for the made-up Mehra Rao & Associates: counts of returns due in the next seven days, overdue, documents to check and returns waiting for partner review, the week's due items by client with who is on each and where it stands, documents to check by client, and notices by reply date.",
  },
  compliance: {
    src: img("compliance"),
    width: 1200,
    height: 750,
    title: "The compliance calendar",
    alt: "The compliance calendar for December 2026: a button to add due dates for the next three months, counts by status from not started to filed, a bar to change the status of many items at once, and TDS payments by client with who is on each, the status, the filing date and the acknowledgement number.",
  },
  notice: {
    src: img("notice"),
    width: 1200,
    height: 750,
    title: "A notice, summarised",
    alt: "An ASMT-10 notice for a client: a summary made by the built-in rules with the demand and the reply date, three next steps, buttons to summarise and to create a task for the reply, the notice text, the details with seven days left to reply, and where the reply stands.",
  },
  document: {
    src: img("document"),
    width: 1200,
    height: 750,
    title: "A bill and its checks",
    alt: "A purchase bill a client sent on WhatsApp, shown as text beside its checks: invoice number, date, the supplier's GSTIN valid and registered in Gujarat, adds up, place of supply and not a duplicate, each passing, with buttons to accept, reject or read it again.",
  },
  gst: {
    src: img("gst"),
    width: 1200,
    height: 750,
    title: "GST month-end for one client",
    alt: "GST month-end for one client and November 2026: purchases and sales with tax, the credit GSTR-2B supports with the amount at risk, an estimate of tax payable for the partner to check, a note that only accepted bills go into the Tally export, and the purchase register with each bill's status.",
  },
  website: {
    src: img("website"),
    width: 1200,
    height: 750,
    title: "The firm's own website",
    alt: "The firm's website on a computer: a box asking what you need help with, due dates for a private limited company that files GST monthly and has TDS, cards to explain a notice, check a GSTIN and send bills, and the assistant's panel on the right.",
  },
  mePhone: {
    src: img("me-phone"),
    width: 420,
    height: 909,
    title: "A client's own page, on a phone",
    alt: "A client's own page on a phone, opened from WhatsApp: the date the link works until, the documents still needed month by month with a button to open the upload page, and the start of their due dates with where each stands.",
  },
} satisfies Record<string, Shot>;

// ---------------------------------------------------------------------------

export const CA: Product = {
  slug: "ca",
  card: {
    for: "CA firms",
    body: "For chartered accountancy firms that handle GST, TDS, income tax and company filings for their clients.",
    covers: [
      "Clients with PAN, GSTINs and services",
      "The compliance calendar, with partner sign-off",
      "Documents read and checked as they arrive",
      "GST month-end, the GSTR-2B match and Tally export",
      "Notices, the DSC register and fee billing",
      "A website with an assistant and each client's own page",
    ],
    shot: SHOTS.website,
  },
  /** In the breadcrumb. */
  name: "CA OS",
  seoTitle: "CA OS, a white-label system for CA firms",
  description:
    "CA OS is a back office and website for CA firms, set up under your name by Actuate Ops: due dates, partner sign-off, bills, GST month-end, notices and fees.",
  title: "CA OS.",
  lede: "A back office and website for a CA firm, under your name. It works out every client's due dates, reads and checks the bills clients send, and holds each return until a partner signs it off.",
  demoNote: "Shown here as a demo for a made-up firm, Mehra Rao & Associates. It isn't live with a business yet.",
  whatsapp: "Hi Actuate Ops, I run a CA firm and I'd like to talk about CA OS.",
  what: {
    eyebrow: "What it is",
    title: "One system for deadlines, documents and month-end.",
    shot: SHOTS.today,
    body: "CA OS runs a CA firm's work: clients and their registrations, the due dates that follow from them, tasks and timesheets, the bills clients send, GST month-end, notices, digital signatures and fee invoices. It prepares the work. It doesn't file returns or send anything to the government: your team files on the government portals, as now. We set it up for one firm at a time, under that firm's name.",
  },
  modules: {
    eyebrow: "Modules",
    title: "The back office, module by module.",
    body: "Each module is switched on or off for each firm. A practice that only files income tax returns needs less than one doing GST month-end for every client.",
    groups: [
      {
        name: "Firm core",
        sub: "Clients, deadlines and who does what.",
        shots: [SHOTS.compliance, SHOTS.notice],
        items: [
          { name: "Clients", body: "Every client with their type, PAN, TAN, GSTINs and how each files, services, monthly retainer and who handles them. Related businesses can be grouped." },
          { name: "Compliance calendar", body: "Due dates for every client and service, added three months ahead, with who's on each and where it stands. Many items can change status at once." },
          { name: "Work", body: "Tasks on a board from to do to done, with checklists, and each week's timesheets by person and client." },
          { name: "Notices", body: "GST, income tax and ROC notices with the reply date and the demand. A summary gives next steps, which become a task for the reply." },
          { name: "DSC register", body: "Every digital signature, its class, whether the token is with you or the client, and when it expires, with an alert 30 days before." },
        ],
      },
      {
        name: "Month-end",
        sub: "From the client's bills to the books.",
        shots: [SHOTS.document, SHOTS.gst],
        items: [
          { name: "Documents", body: "Bills and statements arrive by WhatsApp, the client's upload link or your own upload. Each is sorted, read and checked, and sales and purchase registers come in from a spreadsheet or CSV." },
          { name: "GST month-end", body: "The purchase and sales registers for a client and month, the GSTR-2B match, an estimate of tax payable for the partner, and an export of accepted bills to Tally or a CSV." },
        ],
      },
      {
        name: "Clients' side and the firm",
        sub: "What clients see, and the firm's own numbers.",
        shots: [SHOTS.website],
        items: [
          { name: "The AI-first website", body: "Your own website with an assistant beside every screen. Visitors see the due dates for a business like theirs, check a GSTIN, have a notice explained, send a bill and see your services and fees." },
          { name: "The client's own page", body: "Opened from a link on WhatsApp: what's still needed each month, their upload link, their due dates with where each stands, and their invoices." },
          { name: "Upload link", body: "Each client's own page for sending bills and statements by photo or file. A new link cancels the old one." },
          { name: "Billing", body: "Fee invoices with GST and a UPI link, receipts, and what each client still owes." },
          { name: "Reports", body: "Fees billed and collected, returns filed on time and late, open work by person, where the hours go and how documents arrive." },
        ],
      },
    ],
  },
  roles: {
    eyebrow: "Who sees what",
    title: "Each person sees their part.",
    body: "Four roles come with it, and you choose who has which. Only a partner signs off a return. Staff and article assistants don't see billing.",
    items: [
      { name: "Partner", body: "Everything, including sign-off, settings and the team.", tag: "Signs off returns" },
      { name: "Manager", body: "All client work, billing, WhatsApp and reports.", tag: "No settings or team" },
      { name: "Staff", body: "Compliance, tasks, documents, GST and notices, with clients and the DSC register to view.", tag: "No billing" },
      { name: "Article assistant", body: "Tasks, documents and GST registers, with clients and the compliance calendar to view.", tag: "No billing or notices" },
    ],
  },
  ai: {
    eyebrow: "AI and people",
    title: "AI where it helps. A person where it matters.",
    body: "AI reads and sorts. Due dates, the checks on each bill and the GSTR-2B match are plain rules, never a model.",
    phones: [SHOTS.mePhone],
    helpsTag: "AI",
    helpsTitle: "Where AI helps",
    helps: [
      { name: "Reading documents", body: "It sorts what clients send and reads each bill: the supplier, GSTIN, invoice number, date and amounts. The checks then run on what it read. By default a person accepts each bill. Within limits, bills that pass every check are accepted on their own." },
      { name: "Bills on WhatsApp", body: "Files a client sends on WhatsApp become documents for the right month, are read and checked, and a thank-you is drafted. Other messages go to a person." },
      { name: "Notice summaries", body: "Paste a notice's text and it summarises what the notice is about, the demand, the reply date and next steps." },
      { name: "Reminders to clients", body: "On the 3rd and 8th of the month, GST clients who haven't sent last month's documents get a reminder with their upload link. On Mondays, fee invoices a week or more overdue get a reminder. A person approves each batch, or within limits they go on schedule." },
      { name: "The website's assistant", body: "It answers visitors from your own dates, services and fees, explains notices in plain words, and hands over to a person whenever they ask. It never gives tax advice." },
    ],
    personTag: "A person",
    personTitle: "Where a person decides",
    person: [
      "Bills that fail any check, and anything unclear, wait for a person.",
      "A partner signs off each return before it can be marked filed.",
      "A person always writes the reply to a notice.",
      "Files from a number that isn't a client's wait in one queue: Needs a person.",
      "Your team files every return on the government portals. Nothing here files or sends anything to the government.",
    ],
  },
  rules: {
    eyebrow: "Rules it keeps",
    title: "The rules a CA firm works to, built in.",
    body: "This is what the software does. It isn't legal or tax advice, and a partner still has the final word.",
    items: [
      { name: "Standard due dates", body: "Each client's dates follow from their services and registrations: GSTR-1 on the 11th and GSTR-3B on the 20th for monthly filers, the 22nd or 24th by state under QRMP, and the income tax return on 31 July, or 31 October for a company or with a tax audit. When the government extends a date, you change it and the change sticks." },
      { name: "Partner sign-off", body: "Staff move a return to For partner review. Only a partner signs it off, and with sign-off switched on no one else can mark it filed before that." },
      { name: "GSTIN check", body: "Every GSTIN is checked for its format, state code and check digit. Whether a registration is active is left to the GST portal." },
      { name: "Checks on every bill", body: "Each bill is checked for an invoice number and date, the supplier's GSTIN, whether the taxable value and tax add up to the total within a rupee, CGST and SGST or IGST by state, the month and duplicates." },
      { name: "The GSTR-2B match", body: "A bill matches when the supplier's GSTIN and invoice number agree and the amounts agree within a rupee. Tax on bills missing from GSTR-2B is shown as at risk." },
      { name: "Only accepted bills go to Tally", body: "The Tally export holds accepted bills only, posted to the ledger names set in Settings to match the client's books." },
    ],
  },
  setup: {
    eyebrow: "Setting it up",
    title: "How we set it up for your firm.",
    body: "Step by step, with your team, and with your old system still there until you're sure.",
    stepLabel: "Step",
    steps: [
      { title: "The Sprint", body: "We sit with your team for two weeks and see how the firm really runs: the deadlines, the paperwork from clients, sign-off and the exceptions." },
      { title: "Choose the modules", body: "Together we pick what to switch on now and what can wait." },
      { title: "Your brand and domain", body: "Your name, logo and colour on everything, and your website on your own domain." },
      { title: "Move your data in", body: "Clients with their PAN, GSTINs and services, and the DSC register, come across from your sheets. Due dates for the next three months follow, and we check them with you." },
      { title: "Run alongside your old system", body: "For a while it runs next to what you use now. We train partners, managers, staff and article assistants on your own clients, so the team can compare before anything depends on it." },
      { title: "Go live", body: "When you're happy, it becomes the system you run on. We keep it running and change it as you do." },
    ],
  },
  demo: {
    eyebrow: "About the demo",
    title: "What you see here is a demo.",
    body: "CA OS is built and runs as a demo for a made-up business, Mehra Rao & Associates in Ahmedabad. It isn't live with any business yet. The screenshots on this page come from that demo, with made-up data.",
    listTitle: "Simulated in the demo",
    simulated: [
      "WhatsApp runs in a built-in simulator. Messages, drafts and approvals go through the real steps, but nothing reaches a real phone.",
      "AI is switched off. Plain rules read bills from their text and summarise notices, so the screens work the same way. A photo of a bill waits for a person to fill in.",
      "Fee invoices carry UPI links to the firm's own UPI ID. There's no payment gateway, so someone records each payment.",
      "Sign-in is one click as any role. A real install emails a sign-in code.",
      "The sample data fills itself in again each day.",
    ],
    ask: "Want to see it running? Ask, and we'll walk you through it on a call.",
  },
  talk: {
    eyebrow: "Talk to us",
    title: "Thinking about it for your firm?",
    body: "Tell us how your firm works today. We'll say honestly whether CA OS fits, and what we'd set up first.",
  },
};
