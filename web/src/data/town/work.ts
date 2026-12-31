// DRAFT COPY: written by the agent, for the owner to correct.
//
// Words for /work and the frame of the sample project pages. The case study's
// own words live only in data/ledger-locker.json (rules in
// .kiro/steering/case-study-rules.md) and are used as written. The sample
// projects' words live in src/content/examples/*.md, unchanged.
// British English, sentence case, no em dashes, no exclamation marks, "we"
// voice.

export const WORK_META = {
  title: "Our work: a case study and sample projects · Actuate Ops",
  description:
    "A real case study, told without the client's name: how we took an accounting firm's idea to a costed, buildable plan. Then sample projects that show how an AI OS module handles one task.",
  crumb: "Work gallery",
};

export const WORK_INTRO = {
  eyebrow: "Work",
  title: "Our work.",
  lede: "First, a real case study, told without the client's name. Then sample projects that show how an AI OS module handles one task from start to finish.",
  onPageLabel: "On this page",
  onPage: [
    { label: "Case study", href: "#case-study" },
    { label: "Sample projects", href: "#samples" },
  ],
};

export const WORK_SECTIONS = {
  case: {
    id: "case-study",
    eyebrow: "Case study",
    title: "Real client work.",
  },
  samples: {
    id: "samples",
    eyebrow: "Sample projects",
    title: "How a module handles one task.",
    lede: "Each sample follows one task: where AI belongs, how it was tested and what it is worth. They are illustrative, not client work. The businesses, people and numbers are invented.",
    badge: "Sample",
    open: "Read the sample",
  },
};

/** The frame of each sample project page (/work/<slug>). */
export const SAMPLE_PAGE = {
  badge: "Sample project",
  note: "This is a sample project. The business, its people and its numbers are invented to show how the work goes.",
  back: { label: "All our work", href: "/work" },
  next: "Next sample",
};

// DRAFT: frame words for the Work pages' next cues (same labels as /ai-os).
export const WORK_CUES = {
  start: "Start here",
  next: "Next",
  nextStop: "Next stop",
};

// DRAFT: labels on the sample project pages, ported from the old example
// page (components/pages/ExampleBody.astro) so the wording stays the same.
export const SAMPLE_LABELS = {
  onPageLabel: "On this page",
  facts: { sector: "Sector", city: "Where", team: "Team", workflow: "Workflow" },
  headline: "What it's worth",
  lanes: {
    id: "lanes",
    eyebrow: "The steps",
    title: "Where AI belongs",
    /** "{ai} of {total} steps need AI. …" */
    lead: "{ai} of {total} steps need AI. The rest is plain software and a person's judgement.",
    step: "Step",
    names: { software: "Software", ai: "AI", you: "You" },
  },
  test: {
    id: "test",
    eyebrow: "The test",
    title: "The test and what it's worth",
    evalsTitle: "The test",
    passedLine: "past cases handled correctly before going live.",
    barLabel: "{passed} passed, {failed} failed",
    passed: "Passed",
    failed: "Failed",
    causes: "Why the others failed",
    cost: "Cost per task",
    impactTitle: "What it's worth",
    impact: { revenue: "Revenue", cost: "Cost", risk: "Risk" },
  },
  story: {
    id: "story",
    eyebrow: "The story",
    title: "The story",
  },
};
