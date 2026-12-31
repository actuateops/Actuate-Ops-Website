// Words for the home page. From docs/redesign/mockups/shared/content.js
// (placeholder copy, used as written). Page builders: add each home section's
// words here as its own export (SERVICES, AI_OS, HOW, WORK, ABOUT, TALK).
import type { StopId } from "./site.ts";

export const HERO = {
  kicker: "IT services, built with AI",
  title: "Everything your business runs on, built with AI.",
  lede: "We design and build your website, apps and dashboards, get you found on Google and in AI answers, and set up your own AI OS to take the busywork off your team.",
  primary: { label: "Talk to us", href: "/talk" },
  secondary: { label: "Try your AI OS", href: "/ai-os#try" },
  // "Where can I go" lines under the buttons.
  doors: [
    { id: "services", label: "See what we build", note: "Websites, apps, marketing, dashboards and care", href: "/services" },
    { id: "ai-os", label: "Try your AI OS", note: "Pick your business and see your own system", href: "/ai-os" },
    { id: "how", label: "See how we work", note: "Sprint, pilot, partner", href: "/how" },
  ],
};

export const HOME_META = {
  title: "Actuate Ops · IT services, built with AI",
  description:
    "We design and build your website, apps and dashboards, get you found on Google and in AI answers, and set up your own AI OS to take the busywork off your team.",
};

// ---------------------------------------------------------------------------
// Home sections. Titles, ledes, lists and stage words: content.js as written.
// Lines marked DRAFT below are written by the agent, for the owner to correct
// (British English, sentence case, "we" voice).
// ---------------------------------------------------------------------------

export interface ServiceGroup {
  id: Extract<StopId, "build" | "grow" | "design" | "data" | "care">;
  name: string;
  line: string;
  items: string[];
  ai: string;
}

export const SERVICES = {
  eyebrow: "Services",
  title: "One team for everything digital.",
  lede: "AI does the first draft of the routine work, so our people spend their time on the decisions. You get more done, sooner, at a fair price.",
  enter: "Stops 01 to 05 · Services",
  aiTag: "AI",
  all: { label: "See all services", href: "/services" }, // DRAFT
  groups: [
    {
      id: "build",
      name: "Build",
      line: "Websites, stores and apps your customers enjoy using.",
      items: ["Website design and development", "Online stores", "Web apps and portals", "Mobile apps"],
      ai: "AI drafts layouts, copy and test cases. Our designers and engineers decide what ships.",
    },
    {
      id: "grow",
      name: "Grow",
      line: "Get found, get chosen, get the enquiry.",
      items: ["SEO", "AEO", "Digital marketing", "Content and copywriting", "Local listings"],
      ai: "AI researches keywords and drafts content every week. A person checks every word before it goes out.",
    },
    {
      id: "design",
      name: "Design",
      line: "A look and feel people remember.",
      items: ["Brand identity", "UI and UX design", "Graphics and video"],
      ai: "AI explores many directions quickly. You choose, we refine by hand.",
    },
    {
      id: "data",
      name: "Data",
      line: "See your business on one screen.",
      items: ["Dashboards and reports", "Integrations", "Data clean-up and migration"],
      ai: "AI spots unusual numbers and explains them in plain words.",
    },
    {
      id: "care",
      name: "Care",
      line: "We keep it running, safe and up to date.",
      items: ["Hosting and care", "Security and backups", "Support"],
      ai: "AI watches for problems around the clock and tells a person straight away.",
    },
  ] as ServiceGroup[],
};

export const AI_OS = {
  eyebrow: "Your AI OS",
  title: "Your own AI OS, one module at a time.",
  lede: "Your AI OS is one system for your business, made of modules. Start with the one that costs you the most time. Each module comes with agents: small AI helpers that do the routine work and bring every important decision to a person.",
  modulesTitle: "Modules",
  modesTitle: "Mode",
  modules: [
    { name: "Customer support", agent: "Support agent" },
    { name: "Enquiries and leads", agent: "Enquiry agent" },
    { name: "Bookings and scheduling", agent: "Scheduling agent" },
    { name: "Quotes and invoices", agent: "Billing agent" },
    { name: "Payment follow-ups", agent: "Collections agent" },
    { name: "Stock and orders", agent: "Stock agent" },
    { name: "Accounts and month-end", agent: "Accounts agent" },
    { name: "Marketing and reviews", agent: "Marketing agent" },
    { name: "Reports and dashboards", agent: "Reporting agent" },
  ],
  modes: [
    { id: "shadow", name: "Shadow", line: "The agent only drafts. We compare its drafts with what your team actually did." },
    { id: "assisted", name: "Assisted", line: "The agent prepares the work. A person approves each action." },
    { id: "auto", name: "Auto", line: "The agent acts on its own, within limits you set. Every action is logged and there is an off switch." },
  ],
  modesNote: "An agent only moves to Auto after it has passed tests on your own past work.",
  primary: { label: "Try your AI OS", href: "/ai-os#try" },
  secondary: { label: "See every module", href: "/ai-os" }, // DRAFT
};

export type HowItemState = "done" | "active" | "todo" | "up" | "down";
export interface HowStage {
  id: string;
  number: string;
  name: string;
  when: string;
  title: string;
  body: string;
  points: string[];
  dash: {
    title: string;
    stat: { label: string; from: number; to: number; of?: number };
    series?: number[];
    list: { label: string; state: HowItemState }[];
  };
}
export interface HowLabels {
  screenTitle: string;
  screenLabel: string;
  sampleNote: string;
  markersLabel: string;
  ofWord: string;
  states: Record<HowItemState, string>;
  chart: { title: string; x: string; unit: string; help: string };
}

export const HOW = {
  eyebrow: "How we work",
  title: "Start small. Prove it. Then grow together.",
  lede: "The same three stages for a website, an app or your AI OS. Each stage earns the right to the next.",
  more: { label: "Read more about how we work", href: "/how" }, // DRAFT
  stages: [
    {
      id: "sprint",
      number: "01",
      name: "Sprint",
      when: "Weeks 1 to 2",
      title: "We sit with your team and plan it.",
      body: "We learn how your business works, agree what to build first and show you a clickable first version before any big spend.",
      points: ["A map of what you need", "A clickable first version", "A plan with dates and costs"],
      dash: {
        title: "Sprint board",
        stat: { label: "Ideas mapped", from: 0, to: 24 },
        list: [
          { label: "Talk to the team", state: "done" },
          { label: "Map the pages and tasks", state: "done" },
          { label: "Find the busywork", state: "active" },
          { label: "Clickable first version", state: "todo" },
        ],
      },
    },
    {
      id: "pilot",
      number: "02",
      name: "Pilot",
      when: "Weeks 3 to 6",
      title: "We build it and switch it on gently.",
      body: "We build on your real content and data, test it on past work and go live step by step. AI tasks start in shadow mode, so nothing goes out without a person.",
      points: ["Built on your real data", "Tested on past work", "Shadow mode first"],
      dash: {
        title: "Pilot checks",
        stat: { label: "Checks passed", from: 0, to: 38, of: 40 },
        list: [
          { label: "Pages built", state: "done" },
          { label: "Tested on last month's work", state: "done" },
          { label: "Shadow mode running", state: "active" },
          { label: "Go live", state: "todo" },
        ],
      },
    },
    {
      id: "partner",
      number: "03",
      name: "Partner",
      when: "Ongoing",
      title: "We run it and keep improving it.",
      body: "Hosting, care and a monthly review. We watch the numbers, fix what slows you down and add the next piece when you are ready.",
      points: ["Hosting and care", "A monthly review", "The next module when you want it"],
      dash: {
        title: "Live this month",
        stat: { label: "Tasks handled by agents", from: 0, to: 1240 },
        series: [12, 18, 16, 24, 30, 28, 36, 41, 39, 47, 52, 58],
        list: [
          { label: "Website enquiries", state: "up" },
          { label: "Time to reply", state: "down" },
          { label: "Next module: Payment follow-ups", state: "active" },
        ],
      },
    },
  ] as HowStage[],
  labels: {
    // DRAFT: the dashboard's window title, status words and chart words.
    screenTitle: "Sample project · How we work",
    screenLabel: "Stage dashboard, sample data",
    sampleNote: "Sample data",
    markersLabel: "Stages",
    ofWord: "of",
    states: { done: "Done", active: "In progress", todo: "Next", up: "Up", down: "Down" },
    chart: {
      title: "Tasks handled by agents each week",
      x: "Week",
      unit: "tasks",
      help: "Point at the chart, or focus it and use the arrow keys, to read each week.",
    },
  } as HowLabels,
};

export const WORK = {
  eyebrow: "Work",
  title: "Our work.",
  lede: "A real case study, told without the client's name.",
  // The card's tag, name and line come from data/ledger-locker.json as written.
  href: "/work/ledger-locker",
  all: { label: "See all our work", href: "/work" }, // DRAFT
};

export const ABOUT = {
  eyebrow: "About us",
  title: "You work with us, directly.",
  lede: "A small team. The people who plan your project are the people who build it and answer your messages.",
  people: [
    { name: "Lokesh Jain", role: "CEO", line: "Partner at ZS · data, analytics and AI for pharma", photo: "/images/lokesh.webp" },
    { name: "Neelesh Jain", role: "CTO", line: "Forward deployed engineer · Amadeus, SAP", photo: "/images/neelesh.webp" },
    { name: "Twinkle Jain", role: "CMO", line: "Chief Marketing Officer · 10+ years in IT", photo: "/images/twinkle.webp" },
  ],
  photoAlt: "Portrait of", // DRAFT: "Portrait of <name>"
  more: { label: "More about us", href: "/about" }, // DRAFT
};

export const TALK = {
  eyebrow: "Talk to us",
  title: "Tell us what you want to build.",
  lede: "A short message is enough. We usually reply within two working days.",
  primary: { label: "Talk to us", href: "/talk" },
  // WhatsApp label, note and link come from data/site.ts (WHATSAPP, whatsappHref).
  backLabel: "Back to", // DRAFT
};
