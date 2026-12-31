// DRAFT COPY: written by the agent, for the owner to correct.
//
// Words for /how (How we work). The three stages and their sample dashboard
// come from home.ts (HOW, content.js as written) so the home section and this
// page never drift apart. Everything else here is new draft copy.
// British English, sentence case, no em dashes, no exclamation marks, "we"
// voice. No prices, numbers, clients or guarantees.
import { HOW } from "./home.ts";

export { HOW };

export const HOW_META = {
  title: "How we work: sprint, pilot, partner · Actuate Ops",
  description:
    "Every Actuate Ops project runs in three stages: a Sprint to plan it with your team, a Pilot to build it and test it on your real work, then Partner to run it and keep improving it.",
  crumb: "How-we-work road",
};

export const HOW_INTRO = {
  eyebrow: "How we work",
  title: HOW.title,
  lede: HOW.lede,
  onPageLabel: "On this page",
  onPage: [
    { label: "The three stages", href: "#stages" },
    { label: "What you get", href: "#get" },
    { label: "How we use AI", href: "#ai" },
    { label: "Questions", href: "#questions" },
  ],
};

/** Section ids and headings on the page, in order. */
export const HOW_SECTIONS = {
  stages: {
    id: "stages",
    eyebrow: "The three stages",
    title: "Sprint, pilot, partner.",
    lede: "Scroll through the stages. The screen shows what a sample project looks like at each one.",
  },
  get: {
    id: "get",
    eyebrow: "What you get",
    title: "What you have at the end of each stage.",
    lede: "Each stage ends with something you can see and use, before you decide on the next one.",
  },
  ai: {
    id: "ai",
    eyebrow: "How we use AI",
    title: "AI where it helps. People where it matters.",
    lede: "AI makes us faster. It never decides on its own what reaches your customers.",
  },
  questions: {
    id: "questions",
  },
};

/** What you get at the end of each stage (matches HOW.stages by id). */
export const DELIVERABLES: { id: string; name: string; when: string; items: string[] }[] = [
  {
    id: "sprint",
    name: "Sprint",
    when: "Weeks 1 to 2",
    items: [
      "A map of how the work is done today",
      "A short list of what to build first, and why",
      "A clickable first version to try",
      "A plan with dates and costs",
    ],
  },
  {
    id: "pilot",
    name: "Pilot",
    when: "Weeks 3 to 6",
    items: [
      "Your website, app or module, built on your real content and data",
      "Test results on past work, in plain words",
      "For AI tasks, shadow mode results compared with what your team did",
      "Go live step by step, with your team shown how it works",
    ],
  },
  {
    id: "partner",
    name: "Partner",
    when: "Ongoing",
    items: [
      "Hosting, updates and backups",
      "A monthly review of the numbers",
      "Fixes and small changes when you ask",
      "The next piece, when you are ready",
    ],
  },
];

/** How we use AI: six principles (an even number, so no card sits alone). */
export const PRINCIPLES: { title: string; text: string }[] = [
  {
    title: "AI drafts, people decide",
    text: "AI does the first draft of routine work: layouts, copy, code, test cases and replies. Our designers and engineers check everything before it reaches you.",
  },
  {
    title: "Mostly plain software",
    text: "Most of a good system is ordinary, reliable software. We use AI only for the steps that need judgement, such as reading a message or sorting a bill.",
  },
  {
    title: "Tested on your past work",
    text: "Before an AI task goes live, we run it on work your team has already done and show you how often it got it right.",
  },
  {
    title: "Shadow mode first",
    text: "New AI tasks start by drafting only. They take on more once they have earned it, and never beyond the limits you set.",
  },
  {
    title: "Built into the tools you use",
    text: "We connect to WhatsApp, email, your accounting software and your spreadsheets, rather than asking you to replace them.",
  },
  {
    title: "You can see everything",
    text: "Every AI action is logged with the reason for it, and you can switch any of it off at any time.",
  },
];

/** Labels on the next cues (same words as /ai-os). */
export const HOW_NEXT = {
  start: "Start here", // DRAFT
  next: "Next", // DRAFT
  stop: "Next stop", // DRAFT
};
