// Every word on the home page, section by section, kept apart from the
// presentation. Sample data is marked as such wherever it appears.

export const HERO = {
  eyebrow: "AI-first rebuilds for small and mid-size businesses",
  title: { lead: "Your business, rebuilt for the ", em: "AI age", tail: "." },
  lede: "We sit with your team, find the few places AI really belongs, and build it into the tools you already use. A person approves anything that matters.",
  primary: { href: "/#xray", label: "X-ray a workflow" },
  secondary: { href: "/#apply", label: "Apply for a founding sprint" },
  stat: {
    value: "3",
    of: "10",
    caption: "steps in a sample workflow need AI. The rest is plain software and your yes.",
  },
};

export const EDGE = {
  eyebrow: "The edge",
  title: "Everyone can buy the same AI. The edge is where you put it.",
  body: [
    "Every business can rent the same models today. Handing everyone a chatbot and hoping isn't a plan: the bills climb and nothing important changes.",
    "What makes the difference is judgement. Where AI belongs in your business, where it doesn't, and how it fits the way your team already works. That's the work of a forward deployed engineer, the role large companies now hire for. We bring it to businesses that can't.",
  ],
  principles: [
    {
      title: "Plain software first",
      body: "Most steps in a workflow are rules, lookups and copying. Ordinary code does those faster and cheaper. AI goes only where judgement is needed.",
    },
    {
      title: "A person approves what matters",
      body: "Anything involving money, promises or customers goes past someone on your team. One click, with the reasons laid out.",
    },
    {
      title: "Built on the tools you have",
      body: "No forced move to new software. We work inside your email, sheets, accounts and CRM, and make them work together.",
    },
    {
      title: "Every step on the record",
      body: "You can see what the system did and why, for every task. If you can't check it, you can't trust it.",
    },
  ],
};

export type Lane = "software" | "ai" | "you";

export const LANES: Record<Lane, { label: string; short: string; note: string }> = {
  software: { label: "Plain software", short: "Software", note: "Rules, lookups, copying. Fast and cheap." },
  ai: { label: "AI", short: "AI", note: "Reading mess, drafting, sorting. Needs judgement." },
  you: { label: "A person", short: "You", note: "Money, promises, exceptions. Your call." },
};

export interface InboxItem {
  id: string;
  from: string;
  subject: string;
  /** What makes it awkward: attachment, format, missing context. */
  detail: string;
  lane: Lane;
  why: string;
}

export const INBOX = {
  eyebrow: "Reality",
  title: "“An email arrives” is never one step.",
  body: "Ask anyone how their work starts and they'll describe something simple. Sit with them for a day and you see forty senders, no two alike: PDFs, photos, forwarded threads, and rules that live in one person's head. Here's a sample morning at a distributor. Sort it the way you think we would.",
  sample: "Sample inbox",
  items: [
    {
      id: "invoice",
      from: "accounts@kiransteel.example",
      subject: "Invoice INV-2207",
      detail: "PDF · same layout every month",
      lane: "software",
      why: "Same supplier, same layout every month. A template reads it and matches it to the purchase order. No AI needed.",
    },
    {
      id: "quote",
      from: "Mehta Traders",
      subject: "Fwd: Fwd: rates for Nashik?",
      detail: "Details spread across a forwarded thread",
      lane: "ai",
      why: "The pallets, the address and the deadline are scattered across three forwards. AI pulls them out and drafts the quote.",
    },
    {
      id: "discount",
      from: "Mehta Traders",
      subject: "Can you do ₹45,000 instead?",
      detail: "Asking for a discount",
      lane: "you",
      why: "A discount is a promise. A person decides, with the margin and the customer's history on screen.",
    },
    {
      id: "status",
      from: "Patel Retail",
      subject: "Where is order 1182?",
      detail: "Status question",
      lane: "software",
      why: "A lookup in the dispatch system. Answered at once, with the tracking link.",
    },
    {
      id: "damage",
      from: "Shree Stores",
      subject: "Photo of damaged cartons",
      detail: "WhatsApp photo, no order number",
      lane: "ai",
      why: "AI reads the photo, finds the likely order and drafts the claim. Any refund still waits for a person.",
    },
    {
      id: "same",
      from: "Joshi & Sons",
      subject: "Same as last time, Sarah already OK'd it",
      detail: "No details at all",
      lane: "you",
      why: "“Same as last time” only makes sense to the person who handled last time. This is the knowledge we write down during the audit.",
    },
    {
      id: "statement",
      from: "Bank",
      subject: "October statement",
      detail: "CSV · fixed format",
      lane: "software",
      why: "A fixed format. Reconciled automatically; only the lines that don't match are flagged.",
    },
    {
      id: "enquiry",
      from: "Website form",
      subject: "New distributor enquiry, Hubli",
      detail: "Free text, mixed Hindi and English",
      lane: "ai",
      why: "AI summarises it, scores the fit and routes it to sales with a suggested reply.",
    },
  ] satisfies InboxItem[],
};

export const PROCESS = {
  eyebrow: "How it works",
  title: "From messy workflow to a system you trust.",
  body: "Three stages, and each one earns the right to the next. The audit finds the right problem. Evals prove the system behaves. Deployment makes it work inside your business. Then the loop runs again.",
  loop: ["Audit", "Build", "Evals", "Deploy", "Observe", "Improve"],
  loopNote: "The loop runs again",
  steps: [
    {
      stage: "Audit",
      title: "Sit with the work",
      body: "We spend time where the work happens, in person around Bengaluru or on screen anywhere. Not the documented process, the real one: every sender, every format, every exception, and the rules that live in one person's head.",
      artefact: "map",
    },
    {
      stage: "Audit",
      title: "Decide where AI belongs",
      body: "Each step is marked as plain software, AI or a person, and weighed on value, effort and risk. You also get the list of things not worth automating, and why.",
      artefact: "lanes",
    },
    {
      stage: "Build",
      title: "Build it to recover",
      body: "A demo follows the happy path. Real work has a thousand ways to go wrong. We build for the exceptions: structured outputs, checks on every step, retries, saved progress, and a clear handover to a person when something isn't safe.",
      artefact: "trace",
    },
    {
      stage: "Evals",
      title: "Prove it on past work",
      body: "Before anything goes live, we run the system on your own past emails, invoices or orders, with the right answers marked by your team. Every failure gets a cause, and you see what each task costs.",
      artefact: "evals",
    },
    {
      stage: "Deploy",
      title: "Switch it on gently",
      body: "It plugs into the tools you already use and starts in shadow mode: it drafts, your team decides. It gets more independence only as it earns trust, within limits you set.",
      artefact: "autonomy",
    },
    {
      stage: "Observe and improve",
      title: "Run the loop",
      body: "We watch the numbers that matter, fix what drifts and report every month. Fixing one workflow always shows the next bottleneck, so the loop runs again.",
      artefact: "loop",
    },
  ],
};

export const DELIVERABLES = {
  eyebrow: "What you get",
  title: "Evidence, not a slide deck.",
  body: "Every engagement ends with work you can check, explained twice: once for your engineers and once for your board.",
  items: [
    { title: "Workflow audit", body: "The real process, mapped step by step, with every exception and who handles it today." },
    { title: "System architecture", body: "What we built, which tools and models it uses, and why each part exists." },
    { title: "Evaluation report", body: "Pass rates on your own past work, failure causes, thresholds and open risks." },
    { title: "Deployment controls", body: "Shadow mode, approval rules, limits and an off switch. Every action logged." },
    { title: "Business case", body: "Time saved, errors avoided, revenue won and cost per task, in plain numbers." },
  ],
};

export const ENGAGEMENT = {
  eyebrow: "Engagement",
  title: "Two weeks to know. Thirty days to prove.",
  body: "We start small and earn the next step. You can stop after any stage and keep everything we've made.",
  sprint: {
    label: "The Suvriti Sprint",
    when: "Weeks 1–2",
    body: "We map one team's workflows and tell you where AI belongs, what it's worth and what we'd build first.",
    gives: ["Workflow audit", "Business case"],
    founding: "Free for founding clients",
  },
  pilot: {
    label: "The pilot",
    when: "30 days",
    body: "One workflow, built properly. Every week adds capability to the same build, and every week ends with something you can check.",
    weeks: [
      { days: "Days 1–7", title: "Build the agent", check: "Day 7", gives: "It completes the real workflow and shows every step it took." },
      { days: "Days 8–14", title: "Make it recover", check: "Day 14", gives: "Predictable outputs, and it picks up again after a failure." },
      { days: "Days 15–21", title: "Measure it", check: "Day 21", gives: "Tested on your past work, with known failure causes and cost per task." },
      { days: "Days 22–30", title: "Explain and decide", check: "Day 30", gives: "The case for going live, clear to your engineers and your executives." },
    ],
  },
  after: [
    { label: "Go live", body: "Shadow mode first. More independence as it earns trust, never past the limits you set." },
    { label: "Run the loop", body: "Results every month, model updates when better or cheaper ones arrive, then the next workflow." },
  ],
  pricing: "Prices depend on the workflow. The Sprint tells you what we'd build and what it would cost before you commit to anything.",
};

export const BUILD = {
  eyebrow: "Under the hood",
  title: "Every week adds capability to the same build.",
  body: "This is what separates a system you can run your business on from a clever demo. Pick a week to see what it adds.",
  weeks: [
    {
      label: "Week 1",
      title: "It works",
      body: "An agent that completes one real workflow, using your tools, inside firm limits, and records every step.",
      chips: ["Agent loop", "Tools", "Guardrails", "Deliberate memory", "Audit trail"],
    },
    {
      label: "Week 2",
      title: "It recovers",
      body: "Answers in a fixed structure, checked every time. Progress is saved, so a failure means a pause, not a mess.",
      chips: ["Structured outputs", "Schema validation", "Saved progress", "Resume after failure", "Explicit failure paths"],
    },
    {
      label: "Week 3",
      title: "It's measured",
      body: "Tested against a set of real cases with known right answers. Failures are sorted by cause, and every task has a price.",
      chips: ["Retries with backoff", "Failure categories", "Golden dataset", "Eval suite", "Cost per task"],
    },
    {
      label: "Week 4",
      title: "It's defended",
      body: "Written up so anyone can check it: what it does, why it's built this way, how well it works and what it's worth.",
      chips: ["Workflow audit", "System architecture", "Evaluation report", "Deployment controls", "Business case"],
    },
  ],
  models: "We don't marry one AI provider. Each task gets the model that does it well for the least money, and we switch when a better one arrives.",
};

export const FITS = {
  eyebrow: "Where it fits",
  title: "The busywork every growing business has.",
  items: [
    { area: "Sales", examples: ["Quote requests", "Lead sorting", "Follow-ups that don't slip"] },
    { area: "Finance", examples: ["Invoice intake", "Bank reconciliation", "Payment reminders"] },
    { area: "Operations", examples: ["Order intake", "Dispatch updates", "Supplier emails"] },
    { area: "Customer service", examples: ["Triage", "Drafted replies", "Refunds with approval"] },
    { area: "Admin and people", examples: ["Documents", "Onboarding", "Routine questions"] },
    { area: "Your product", examples: ["AI-first features", "Self-serve answers", "Smarter search"] },
  ],
};

export const EXAMPLES = {
  eyebrow: "Examples",
  title: "What it could look like.",
  note: "These are illustrative examples, not client work. Their figures are made up to show the method. Real case studies replace them as projects finish.",
};

export const XRAY = {
  eyebrow: "Try it",
  title: "X-ray one of your workflows.",
  body: "Describe a task that eats your team's time. You'll get a first sketch of where software, AI and people would fit. It's a starting point: the real process always has more exceptions, and finding them is what the Sprint is for.",
  label: "Describe one task, the way you'd explain it to a new colleague",
  placeholder: "Customers email us for quotes. Someone checks the rates in a spreadsheet, works out delivery, and replies with a price…",
  suggestions: [
    { label: "Quote requests", text: "Customers email us for quotes. Someone checks the rates in a Google Sheet, works out delivery and replies with a price. Regular customers often ask for a discount." },
    { label: "Supplier invoices", text: "We type supplier invoices into Tally by hand and match them to purchase orders. Some arrive as PDFs, some as WhatsApp photos." },
    { label: "Appointments", text: "Patients message our clinic on WhatsApp to book, move or cancel appointments. The front desk answers when it can, often the next morning." },
  ],
  privacy: "We don't store what you type. It goes to an AI model to make the sketch, and is then discarded.",
  note: "This is the process as you describe it. The real one has more exceptions; that's what the Sprint finds.",
};

export const APPLY = {
  eyebrow: "Start",
  title: "Apply for a founding sprint.",
  body: "We're taking on a small number of founding clients. Their Sprint is free; in return we ask for honest feedback and, if it works, permission to tell the story. If you'd rather just talk first, say so below.",
  done: "Thanks. We'll reply within two working days to set up a call.",
};

export const FAQ = {
  eyebrow: "Questions",
  title: "What owners ask us first.",
  items: [
    {
      q: "Will this replace my team?",
      a: "No. It takes the copying, chasing and retyping off their plate. People keep the decisions and approve anything that matters.",
    },
    {
      q: "Do we have to change our software?",
      a: "No. We build on what you already use, whether that's Tally, Zoho, Google Sheets, WhatsApp Business or your CRM, and make those tools work together.",
    },
    {
      q: "Which AI do you use?",
      a: "Whichever fits each task. We test models on your own work, use cheaper ones where they're good enough, and you're never tied to one provider.",
    },
    {
      q: "What happens when it gets something wrong?",
      a: "It's built to expect that. Uncertain or risky cases go to a person, every step is logged, and each failure feeds the next round of fixes.",
    },
    {
      q: "What about our data?",
      a: "It stays in your systems wherever possible. We agree up front what the system may read, what it may change and what it must never touch.",
    },
    {
      q: "What does it cost?",
      a: "It depends on the workflow. The Sprint tells you what we'd build, what it's worth and what it would cost, before you commit to anything.",
    },
    {
      q: "Do you work outside Bengaluru?",
      a: "Yes. We sit with teams in person around Bengaluru and work remotely with everyone else.",
    },
  ],
};

export const CLOSING = {
  title: "Start with one workflow.",
  body: "Tell us about the task that eats your week. We'll show you where AI belongs in it, and where it doesn't.",
};
