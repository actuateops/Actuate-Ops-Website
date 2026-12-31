// DRAFT COPY: written by the agent, for the owner to correct.
//
// Words for the Your AI OS page (/ai-os). Two kinds of text live here:
// - AIOS: copied as written from docs/redesign/mockups/shared/content.js (AO.aiOs).
// - Everything else (META, INTRO extras, WHAT, FLOW, SAFE, TRY_UI, SEND, TALK):
//   new words written by the agent. British English, sentence case, no em
//   dashes, no exclamation marks, "we" voice. No numbers, clients, results or
//   guarantees; agents always work within limits a person sets.
// Every figure in the demo is sample data and is shown with a "Sample" label.

export interface BusinessType {
  id: string;
  label: string;
  company: string;
  customer: string;
  customers: string;
}
export interface Module {
  id: string;
  name: string;
  line: string;
  agent: string;
  kpi: { label: string; value: string };
  queue: { text: string; value: "Needs you" | "Done" }[];
}
export interface Mode {
  id: "shadow" | "assisted" | "auto";
  name: string;
  line: string;
}

// ---------- From content.js (AO.aiOs), as written ----------
export const AIOS = {
  eyebrow: "Your AI OS",
  title: "Your own AI OS, one module at a time.",
  lede: "Your AI OS is one system for your business, made of modules. Start with the one that costs you the most time. Each module comes with agents: small AI helpers that do the routine work and bring every important decision to a person.",
  tryTitle: "See what your AI OS would look like",
  tryLede: "Pick your type of business and the modules you want. The screen shows a sample day.",
  sampleNote: "Sample data. The business, its people and its numbers are invented.",
  businessTypes: [
    { id: "clinic", label: "Clinic", company: "Sample Family Clinic", customer: "patient", customers: "patients" },
    { id: "shop", label: "Retail shop", company: "Sample Home Store", customer: "customer", customers: "customers" },
    { id: "firm", label: "Accounting firm", company: "Sample & Associates", customer: "client", customers: "clients" },
    { id: "services", label: "Services company", company: "Sample Services Co.", customer: "customer", customers: "customers" },
  ] as BusinessType[],
  // {customer} / {customers} are replaced with the business type's word.
  modules: [
    {
      id: "support",
      name: "Customer support",
      line: "Answers questions on WhatsApp, email and chat, day and night. Hands anything tricky to your team.",
      agent: "Support agent",
      kpi: { label: "Questions answered today", value: "46" },
      queue: [
        { text: "A {customer} asks for a refund on a cancelled order. Reply drafted.", value: "Needs you" },
        { text: "A {customer} asks if you are open on Sunday. Answered from your hours.", value: "Done" },
      ],
    },
    {
      id: "leads",
      name: "Enquiries and leads",
      line: "Reads every new enquiry, asks the right follow-up questions and books a call or visit.",
      agent: "Enquiry agent",
      kpi: { label: "New enquiries today", value: "12" },
      queue: [
        { text: "A large enquiry from your website. Call booked for 4 pm, please confirm.", value: "Needs you" },
        { text: "Three Instagram messages read and answered with prices.", value: "Done" },
      ],
    },
    {
      id: "bookings",
      name: "Bookings and scheduling",
      line: "Fills free slots, sends reminders and reshuffles the day when someone cancels.",
      agent: "Scheduling agent",
      kpi: { label: "Slots filled today", value: "7" },
      queue: [
        { text: "A 3 pm cancellation. Offer the slot to two {customers} on the waiting list?", value: "Needs you" },
        { text: "Tomorrow's reminders sent to 18 {customers}.", value: "Done" },
      ],
    },
    {
      id: "billing",
      name: "Quotes and invoices",
      line: "Drafts quotes and invoices from your price list and sends them once you approve.",
      agent: "Billing agent",
      kpi: { label: "Invoices drafted today", value: "9" },
      queue: [
        { text: "A quote is 12% below your usual price. Send as it is?", value: "Needs you" },
        { text: "Five invoices drafted from today's completed work.", value: "Done" },
      ],
    },
    {
      id: "payments",
      name: "Payment follow-ups",
      line: "Sends polite reminders and matches payments to invoices.",
      agent: "Collections agent",
      kpi: { label: "Payments matched today", value: "14" },
      queue: [
        { text: "A {customer} paid part of an invoice. Mark the rest as due next week?", value: "Needs you" },
        { text: "Friendly reminders sent for four overdue invoices.", value: "Done" },
      ],
    },
    {
      id: "stock",
      name: "Stock and orders",
      line: "Tracks stock, suggests reorders and flags what is running low.",
      agent: "Stock agent",
      kpi: { label: "Items running low", value: "5" },
      queue: [
        { text: "Reorder 40 units from your usual supplier before the weekend?", value: "Needs you" },
        { text: "Stock counts updated from today's sales.", value: "Done" },
      ],
    },
    {
      id: "accounts",
      name: "Accounts and month-end",
      line: "Sorts bills and receipts, and prepares the month-end pack for your accountant.",
      agent: "Accounts agent",
      kpi: { label: "Bills sorted this week", value: "63" },
      queue: [
        { text: "A bill has no matching purchase order. Who approved it?", value: "Needs you" },
        { text: "Receipts from WhatsApp filed under the right months.", value: "Done" },
      ],
    },
    {
      id: "marketing",
      name: "Marketing and reviews",
      line: "Plans campaigns, drafts posts and replies to reviews in your voice.",
      agent: "Marketing agent",
      kpi: { label: "Reviews replied this week", value: "11" },
      queue: [
        { text: "A two-star review mentions a long wait. Reply drafted, please check.", value: "Needs you" },
        { text: "Next week's three posts drafted and scheduled.", value: "Done" },
      ],
    },
    {
      id: "reports",
      name: "Reports and dashboards",
      line: "One screen with the numbers that matter, updated every day.",
      agent: "Reporting agent",
      kpi: { label: "Reports ready this morning", value: "3" },
      queue: [
        { text: "Sales are down on Tuesdays for three weeks. See why?", value: "Needs you" },
        { text: "This morning's summary sent to the owner on WhatsApp.", value: "Done" },
      ],
    },
  ] as Module[],
  // How much an agent may do on its own. A setting per task, never a promise.
  modes: [
    { id: "shadow", name: "Shadow", line: "The agent only drafts. We compare its drafts with what your team actually did." },
    { id: "assisted", name: "Assisted", line: "The agent prepares the work. A person approves each action." },
    { id: "auto", name: "Auto", line: "The agent acts on its own, within limits you set. Every action is logged and there is an off switch." },
  ] as Mode[],
  modesNote: "An agent only moves to Auto after it has passed tests on your own past work.",
  queueTitle: "Needs a person",
};

/** The demo's starting state (BRIEF.md): Clinic, Customer support + Bookings, Assisted. */
export const TRY_DEFAULT = { type: "clinic", modules: ["support", "bookings"], mode: "assisted" as Mode["id"] };

// ---------- DRAFT COPY below this line ----------

export const META = {
  title: "Your AI OS: one system for your business, one module at a time · Actuate Ops",
  description:
    "Your AI OS is one system for your business, made of modules with AI agents that do the routine work and bring every important decision to a person. Try a sample for your type of business.",
  crumb: "AI OS works",
  serviceType: "AI operating system for small and growing businesses",
};

export const INTRO = {
  primary: { label: "Try your AI OS", href: "#try" },
  secondary: { label: "Talk to us", href: "/talk" },
  artLabel: "The AI OS works, the building in our town where your AI OS is made.",
  onPageLabel: "On this page",
  onPage: [
    { label: "What an AI OS is", href: "#what" },
    { label: "The modules", href: "#modules" },
    { label: "How an agent works", href: "#agent" },
    { label: "Modes and safety", href: "#modes" },
    { label: "Try your AI OS", href: "#try" },
  ],
};

export const WHAT = {
  eyebrow: "In plain words",
  title: "What an AI OS is.",
  lede: "It is the software your business runs on day to day, with small AI helpers built in. You don't buy it all at once.",
  points: [
    {
      title: "One system for your business",
      text: "Messages, bookings, bills, stock and reports in one place, with one list of what needs a person. It is made of modules, and each module does one job.",
    },
    {
      title: "Start with what costs you most time",
      text: "We begin with the one task your team spends the most hours on, and get that module right before anything else.",
    },
    {
      title: "Add more modules later",
      text: "When the first module is doing its job, add the next. New modules share the same screen, the same records and the same list.",
    },
    {
      title: "Works with the tools you already use",
      text: "We connect it to what you have today, such as WhatsApp, email, your calendar, your accounting software and your spreadsheets. You don't have to replace them to start.",
    },
  ],
};

export const MODULES = {
  eyebrow: "The modules",
  title: "Pick the modules your business needs.",
  lede: "Each module comes with its own agent. Start with one; the rest can wait.",
  agentLabel: "Agent",
};

export const FLOW = {
  eyebrow: "How an agent works",
  title: "Routine steps by the agent. Decisions by a person.",
  lede: "An agent is a small helper for one kind of task. It follows the steps your team follows today, and it stops and asks when something needs a person.",
  steps: [
    {
      n: "1",
      title: "Something happens",
      text: "A new WhatsApp message, a bill in the inbox, a cancellation.",
      examples: ["A new WhatsApp message", "A bill arrives", "A cancellation"],
    },
    {
      n: "2",
      title: "The agent does the routine steps",
      text: "It looks things up, fills in the details and drafts the reply, using your own rules and records.",
      note: "AI is used only where judgment is needed, such as reading a message or sorting a bill.",
    },
  ],
  outcomeTitle: "Then one of two things",
  outcomes: [
    { id: "done", title: "It finishes the task", text: "Routine work within your limits is done and logged, so you can check it later." },
    { id: "person", title: "It puts it in Needs a person", text: "Anything outside the rules or that matters waits for a person, with the reason written next to it." },
  ],
  orLabel: "or",
  diagramLabel: "How an agent handles a task, in three steps",
};

export const MODES = {
  eyebrow: "Modes and safety",
  title: "You decide how much an agent does on its own.",
  lede: "Each task has its own mode, and you can change it at any time.",
  safeTitle: "Safe by design",
  safe: [
    { title: "Every action is logged", text: "You can see what each agent did, when, and why." },
    { title: "An off switch", text: "Stop any agent at any time. The work goes back to your team." },
    { title: "Limits you set", text: "Amounts, people and times the agent may act on, and nothing beyond them." },
    { title: "Tested on your own past work", text: "Before an agent does more on its own, we test it on work your team has already done." },
    { title: "A person approves anything that matters", text: "Refunds, unusual prices, payments and anything sensitive always wait for a person." },
  ],
};

export const TRY_UI = {
  eyebrow: "Try it",
  businessLegend: "Your business",
  modulesLegend: "Modules",
  modulesHelp: "Pick one or more.",
  keepOne: "Keep at least one module.",
  modeLegend: "Mode",
  screenLabel: "Sample AI OS screen",
  sampleData: "Sample data",
  modulesNav: "Modules",
  doneTitle: "Done",
  backTitle: "Sent back",
  nothingWaiting: "Nothing waiting.",
  noneYet: "None yet.",
  waitingKpi: "Waiting for a person",
  approve: "Approve",
  sendBack: "Send back",
  draftOnly: "Draft only. Nothing is sent.",
  approvedNote: "Approved. Moving to Done.",
  sentBackNote: "Sent back to the agent.",
  howApproved: "Approved",
  howAuto: "Done on its own",
  howBack: "Back with the agent",
  noScript: "Changing the sample needs JavaScript. Without it you see the default sample day.",
  toControls: "Change the sample", // DRAFT (phones: link from the screen to the choices)
  toScreen: "See your sample screen", // DRAFT (phones: link from the choices back to the screen)
};

export const SEND = {
  label: "Send me a version for my business",
  help: "Opens our Talk to us page with your business type and modules filled in. Nothing is sent until you send the form.",
  // {type} and {modules} are filled in by the page script from the visitor's choices.
  task: "Please send me a version of Your AI OS for my business. Type of business: {type}. Modules: {modules}.",
};

export const TALK = {
  eyebrow: "Talk to us",
  title: "Tell us which task costs you the most time.",
  lede: "We will look at how it is done today and suggest which module to start with.",
  primary: "Talk to us",
};

export const NEXT = {
  what: { href: "#modules", name: "The modules", label: "Next" },
  modules: { href: "#agent", name: "How an agent works", label: "Next" },
  agent: { href: "#modes", name: "Modes and safety", label: "Next" },
  modes: { href: "#try", name: "Try your AI OS", label: "Next" },
  intro: { href: "#what", name: "What an AI OS is", label: "Start here" },
  try: { href: "#talk", name: "Talk to us", label: "Next" },
  talk: { href: "/how", name: "How we work", label: "Next stop" },
};

/** Fill {customer} / {customers} for a business type. */
export const words = (text: string, t: BusinessType) =>
  text.replace(/\{customers\}/g, t.customers).replace(/\{customer\}/g, t.customer);
