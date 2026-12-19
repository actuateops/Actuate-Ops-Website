// Every word on the home page, section by section, kept apart from the
// presentation. Sample data is marked as such wherever it appears.

import type { WorthPreset } from "../lib/worth.ts";

export const HERO = {
  eyebrow: "AI-first rebuilds for small and mid-size businesses",
  title: { lead: "The right AI, in the ", em: "right places", tail: "." },
  lede: "We sit with your team, find the few places AI really belongs, and build it into the tools you already use. A person approves anything that matters.",
  primary: { href: "/talk", label: "Talk to us" },
  secondary: { href: "/how", label: "See how it works" },
  promise: {
    value: "2 weeks",
    caption: "to a workflow audit of one team. Free for our founding clients.",
  },
};

export const EDGE = {
  eyebrow: "The edge",
  title: "Everyone can buy the same AI. The edge is where you put it.",
  body: [
    "Every business can rent the same AI models today. Handing everyone a chatbot and hoping isn't a plan: the bills climb and nothing important changes.",
    "What makes the difference is judgement. Where AI belongs in your business, where it doesn't, and how it fits the way your team already works. Large companies hire forward deployed engineers for exactly this. We bring that work to businesses that can't.",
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

export const FITS = {
  eyebrow: "Is it for you?",
  title: "The busywork every growing business has.",
  body: "If your team spends hours copying, chasing and retyping, there's probably a workflow here.",
  byIndustry: "Or see it for your line of work",
  items: [
    { area: "Sales", examples: ["Quote requests", "Lead sorting", "Follow-ups that don't slip"] },
    { area: "Finance", examples: ["Invoice intake", "Bank reconciliation", "Payment reminders"] },
    { area: "Operations", examples: ["Order intake", "Dispatch updates", "Supplier emails"] },
    { area: "Customer service", examples: ["Triage", "Drafted replies", "Refunds with approval"] },
    { area: "Admin and people", examples: ["Documents", "Onboarding", "Routine questions"] },
    { area: "Your product", examples: ["AI-first features", "Self-serve answers", "Smarter search"] },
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
  eyebrow: "Try it",
  title: "“An email arrives” is never one step.",
  body: "Ask anyone how their work starts and they'll describe something simple. Sit with them for a day and you see forty senders, no two alike: PDFs, photos, forwarded threads, and rules that live in one person's head. Here's a sample morning at a distributor. Sort it the way you think we would.",
  sample: "Sample inbox",
  /** Shown when the inbox is empty; {software}, {ai} and {you} are counted from the items. */
  done: {
    title: "That's the Sprint, in miniature.",
    body: "{software} for plain software, {ai} for AI, {you} for you. We do this for every workflow in a team, with your real messages and the exceptions only your people know.",
    cta: "Talk to us about yours",
  },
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

export const EXAMPLES = {
  eyebrow: "Sample projects",
  title: "What it could look like.",
  note: "These sample projects are illustrative, not client work. Their figures are made up to show the method. Real case studies replace them as projects finish.",
};

export const PROCESS = {
  eyebrow: "How it works",
  title: "From messy workflow to a system you trust.",
  body: "Three stages, and each one earns the right to the next. The audit finds the right problem. Testing on your past work proves the system behaves. Deployment makes it work inside your business. Then the loop runs again.",
  loop: ["Audit", "Build", "Test", "Deploy", "Observe", "Improve"],
  loopNote: "The loop runs again",
  steps: [
    {
      stage: "Audit",
      title: "Sit with the work",
      body: "We spend time where the work happens, in person around Bengaluru or on screen anywhere. Not the documented process, the real one: every sender, every format, every exception, and the rules that live in one person's head.",
    },
    {
      stage: "Audit",
      title: "Decide where AI belongs",
      body: "Each step is marked as plain software, AI or a person, and weighed on value, effort and risk. You also get the list of things not worth automating, and why.",
    },
    {
      stage: "Build",
      title: "Build it to recover",
      body: "A demo follows the happy path. Real work has a thousand ways to go wrong. We build for the exceptions: answers in a fixed format, checks on every step, retries, saved progress, and a clear handover to a person when something isn't safe.",
    },
    {
      stage: "Test",
      title: "Prove it on past work",
      body: "Before anything goes live, we run the system on your own past emails, invoices or orders, with the right answers marked by your team. Every failure gets a cause, and you see what each task costs.",
    },
    {
      stage: "Deploy",
      title: "Switch it on gently",
      body: "It plugs into the tools you already use and starts in shadow mode: it drafts, your team decides. It gets more independence only as it earns trust, within limits you set.",
    },
    {
      stage: "Observe and improve",
      title: "Run the loop",
      body: "We watch the numbers that matter, fix what drifts and report every month. Fixing one workflow always shows the next bottleneck, so the loop runs again.",
    },
  ],
};

export const DELIVERABLES = {
  eyebrow: "What you get",
  title: "Evidence, not a slide deck.",
  body: "Every project ends with work you can check, explained twice: once for your engineers and once for your board.",
  items: [
    { title: "Workflow audit", body: "The real process, mapped step by step, with every exception and who handles it today." },
    { title: "System design", body: "What we built, which tools and AI models it uses, and why each part exists." },
    { title: "Test report", body: "Pass rates on your own past work, failure causes, limits and open risks." },
    { title: "Safety controls", body: "Shadow mode, approval rules, limits and an off switch. Every action logged." },
    { title: "Business case", body: "Time saved, errors avoided, revenue won and cost per task, in plain numbers." },
  ],
};

/** "What's it worth?" Industry pages pass their own presets (data/industries.ts). */
export const WORTH = {
  eyebrow: "What's it worth?",
  title: "Put a number on the busywork.",
  body: "Three numbers you already know give a fair first estimate of what a task costs you, and what could come back. The Sprint replaces it with real ones.",
  presetsLabel: "Start from a task",
  hint: "Filled in with typical numbers to start. Change any of them to match yours. It's worked out on this page, and nothing is sent or saved.",
  keyNote: "Each square is one working day of someone's month.",
  sendNote: "Both start your message with these numbers, so you don't have to type them again. Nothing is sent until you press send.",
  how: [
    "Time today: how many come in a month, times the minutes each one takes.",
    "An hour of your team's time: the monthly cost divided by 176 working hours (22 days of 8 hours).",
    "What could come back: between half and three quarters of that time. The rest stays with your people: approvals, exceptions and anything that matters.",
    "Left out: what the software and AI cost to run, which is usually small next to the time, and our price, which the Sprint works out with you.",
  ],
  presets: [
    { id: "quotes", label: "Quote requests", unit: "quote requests", volume: 400, minutes: 15, salary: 35000, stays: "Discounts, credit and quotes above your limit stay with a person." },
    { id: "invoices", label: "Supplier invoices", unit: "supplier invoices", volume: 500, minutes: 8, salary: 28000, stays: "Mismatches, and anything that changes what you pay, stay with a person." },
    { id: "messages", label: "Customer messages", unit: "customer messages", volume: 1500, minutes: 5, salary: 25000, stays: "Refunds, complaints and anything sensitive stay with a person." },
    { id: "appointments", label: "Appointments", unit: "appointment messages", volume: 900, minutes: 4, salary: 22000, stays: "Anything clinical stays with a person, and so does anyone who asks for a call." },
    { id: "documents", label: "Client documents", unit: "client document sets", volume: 120, minutes: 40, salary: 30000, stays: "Reviews, mismatches and every filing stay with a person." },
  ] satisfies WorthPreset[],
};

export const WAYS = {
  eyebrow: "Ways to work",
  title: "Two weeks to know. Thirty days to prove.",
  body: "We start small and earn the next step. You can stop after any stage and keep everything we've made.",
  sprint: {
    label: "The Sprint",
    when: "Weeks 1–2",
    body: "We map one team's workflows and tell you where AI belongs, what it's worth and what we'd build first.",
    gives: ["Workflow audit", "Business case"],
    needs: [
      "A few hours with the people who do the work",
      "Read-only access to the tools involved",
      "One person who can say yes or no",
    ],
    founding: "Free for founding clients",
  },
  pilot: {
    label: "The pilot",
    when: "30 days",
    body: "One workflow, built properly. Every week adds capability to the same build and ends with something you can check. Pick a week to see what it adds.",
    weeks: [
      {
        days: "Days 1–7",
        title: "Build the agent",
        check: "Day 7",
        gives: "It completes the real workflow and shows every step it took.",
        adds: ["Works through the real task", "Uses your tools", "Firm limits", "Remembers what matters", "Every step logged"],
      },
      {
        days: "Days 8–14",
        title: "Make it recover",
        check: "Day 14",
        gives: "Predictable answers, and it picks up again after a failure.",
        adds: ["Answers in a fixed format", "Checked every time", "Saves its progress", "Picks up after a failure", "Hands over when unsure"],
      },
      {
        days: "Days 15–21",
        title: "Measure it",
        check: "Day 21",
        gives: "Tested on your past work, with known failure causes and cost per task.",
        adds: ["Retries when a tool is slow", "Failures sorted by cause", "Real cases, known answers", "A pass rate you can check", "Cost per task"],
      },
      {
        days: "Days 22–30",
        title: "Explain and decide",
        check: "Day 30",
        gives: "The case for going live, clear to your engineers and your executives.",
        adds: ["Workflow audit", "System design", "Test report", "Safety controls", "Business case"],
      },
    ],
    models: "We don't tie you to one AI provider. Each task gets the model that does it well for the least money.",
  },
  after: [
    { label: "Go live", body: "Shadow mode first. More independence as it earns trust, never past the limits you set." },
    { label: "Run the loop", body: "Results every month, model updates when better or cheaper ones arrive, then the next workflow." },
  ],
  pricing: "Prices depend on the workflow. The Sprint tells you what we'd build and what it would cost before you commit to anything.",
};

export const ABOUT = {
  eyebrow: "About",
  title: "You work with us, directly.",
  intro:
    "A small team: one on the business, one on the build, one on getting the word out. No account managers in between: the people who scope your workflow are the people who answer your messages.",
  leaders: [
    {
      name: "Lokesh Jain",
      initials: "LJ",
      role: "CEO",
      tagline: "Partner at ZS · data, analytics and AI for pharma",
      photo: "/images/lokesh.webp",
      alt: "Portrait of Lokesh Jain.",
      body: [
        "Lokesh is a Partner at ZS, the global consulting firm, where he leads data, analytics and technology programmes for pharma and life sciences companies. His work spans cloud analytics, data warehousing and AI-driven analytics, delivered at enterprise scale and held to enterprise standards.",
        "At Actuate Ops he owns the outcome. He decides what we take on, agrees what success looks like with you up front, and holds us to it until the numbers say it worked.",
      ],
    },
    {
      name: "Neelesh Jain",
      initials: "NJ",
      role: "CTO",
      tagline: "Forward deployed engineer · Amadeus, SAP",
      photo: "/images/neelesh.webp",
      alt: "Portrait of Neelesh Jain.",
      body: [
        "Neelesh has spent more than twelve years building enterprise software inside Amadeus and SAP, two of the companies the travel and business worlds run on. Today he leads AI workflow adoption for 20+ designers across France and India, and is PMI-certified in applying generative AI to project delivery.",
        "At Actuate Ops he designs and builds every system. He sits with your team, finds the exceptions nobody wrote down, and ships AI into the tools you already use, with a person approving anything that matters.",
      ],
      link: { href: "https://neeleshjain.com", label: "neeleshjain.com" },
    },
    {
      name: "Twinkle Jain",
      initials: "TJ",
      role: "CMO",
      tagline: "Chief Marketing Officer · 10+ years in IT",
      photo: "/images/twinkle.webp",
      alt: "Portrait of Twinkle Jain.",
      body: [
        "Twinkle has spent more than a decade in the IT industry, working alongside delivery teams and the clients they serve. She has seen how technology gets explained, bought and adopted, and why good work so often goes unnoticed.",
        "At Actuate Ops she leads marketing. She turns what we build into stories owners recognise, and makes sure the businesses we can help hear about us in plain language, not jargon.",
      ],
    },
  ],
  body: [
    "Actuate Ops brings enterprise-grade delivery to businesses that can't hire a team of engineers for it. You work with us from the first day of the audit to the system running in your tools.",
  ],
  facts: [
    { value: "Business + build", label: "a CEO from global consulting, a CTO who builds and a CMO who tells the story" },
    { value: "Enterprise-grade", label: "delivery habits from ZS, Amadeus and SAP, scaled to your size" },
    { value: "Bengaluru", label: "in person nearby, remote anywhere" },
  ],
};

export const XRAY = {
  eyebrow: "Coming soon",
  title: "X-ray one of your workflows.",
  body: "Soon you'll be able to describe a task that eats your team's time and get a first sketch of where software, AI and people would fit. Here's what one looks like.",
  soonNote: "The X-ray isn't open yet. Until it is, tell us about the task and we'll sketch it for you by hand.",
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
      a: "Not unless you want to. Usually we build on what you already use, whether that's Tally, Zoho, Google Sheets, WhatsApp Business or your CRM, and make those tools work together. For some lines of work, such as jewellery, clinics, CA firms, events and dance studios, we also offer a complete system under your own name. That's your choice, never a condition.",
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
      a: "It depends on the workflow. The Sprint tells you what we'd build, what it's worth and what it would cost, before you commit to anything. For founding clients the Sprint is free.",
    },
    {
      q: "Do you work outside Bengaluru?",
      a: "Yes. We sit with teams in person around Bengaluru and work remotely with everyone else.",
    },
  ],
};

export const TALK = {
  eyebrow: "Start",
  title: "Talk to us.",
  body: "Tell us about the task that eats your week. We'll reply by email to set up a short call. We're taking on a few founding clients: their Sprint is free, and in return we ask for honest feedback and, if it works, permission to tell the story.",
  done: "Thanks. We'll be in touch soon, usually within two working days.",
};

export const CLOSING = {
  title: "Start with one workflow.",
  body: "Tell us about the task that eats your week. We'll show you where AI belongs in it, and where it doesn't.",
};
