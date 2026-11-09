// The workflow X-ray: its shape, the checks every result must pass, the
// labelled samples used when the model isn't available, and the scoring
// rules for the eval set. Shared by the Worker (which produces X-rays) and
// the page (which draws them). No DOM or Worker APIs here.

export type Owner = "software" | "ai" | "person";

export interface XrayStep {
  name: string;
  owner: Owner;
  why: string;
  exceptions: string[];
}

export interface Xray {
  workflow: string;
  steps: XrayStep[];
  /** Things to watch for: risks, hidden exceptions, data issues. */
  watch: string[];
  impact: { revenue: string; cost: string; risk: string };
  /** Tools to build on, as named by the visitor (or "your current tools"). */
  tools: string[];
  /** What the Sprint would check first. */
  sprint: string;
}

export const LIMITS = {
  inputMin: 20,
  inputMax: 800,
  stepsMin: 3,
  stepsMax: 9,
  short: 80,
  long: 220,
  list: 4,
};

/** JSON Schema handed to the model (JSON mode). Mirrors the Xray type. */
export const XRAY_JSON_SCHEMA = {
  type: "object",
  properties: {
    workflow: { type: "string" },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          owner: { type: "string", enum: ["software", "ai", "person"] },
          why: { type: "string" },
          exceptions: { type: "array", items: { type: "string" } },
        },
        required: ["name", "owner", "why", "exceptions"],
      },
    },
    watch: { type: "array", items: { type: "string" } },
    impact: {
      type: "object",
      properties: { revenue: { type: "string" }, cost: { type: "string" }, risk: { type: "string" } },
      required: ["revenue", "cost", "risk"],
    },
    tools: { type: "array", items: { type: "string" } },
    sprint: { type: "string" },
  },
  required: ["workflow", "steps", "watch", "impact", "tools", "sprint"],
} as const;

/** Plain, single-line text: no markup, no control characters, trimmed, capped. */
export function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const text = value
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, "")}…`;
}

const cleanList = (value: unknown, max: number, count: number) =>
  (Array.isArray(value) ? value : [])
    .map((v) => clean(v, max))
    .filter(Boolean)
    .slice(0, count);

export interface Checked {
  ok: boolean;
  xray: Xray | null;
  errors: string[];
}

/**
 * Normalises a model response into an Xray and checks the house rules:
 * 3 to 9 steps, at least one step for a person, AI on at most half the steps,
 * every field present. Text is cleaned and capped.
 */
export function checkXray(raw: unknown): Checked {
  const errors: string[] = [];
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const owners: Owner[] = ["software", "ai", "person"];
  const steps: XrayStep[] = (Array.isArray(o.steps) ? o.steps : [])
    .map((s) => (s && typeof s === "object" ? (s as Record<string, unknown>) : {}))
    .map((s) => ({
      name: clean(s.name, LIMITS.short),
      owner: (owners as string[]).includes(String(s.owner)) ? (s.owner as Owner) : ("" as Owner),
      why: clean(s.why, LIMITS.long),
      exceptions: cleanList(s.exceptions, LIMITS.short, 3),
    }));
  const impact = (o.impact && typeof o.impact === "object" ? o.impact : {}) as Record<string, unknown>;
  const xray: Xray = {
    workflow: clean(o.workflow, LIMITS.short),
    steps: steps.slice(0, LIMITS.stepsMax),
    watch: cleanList(o.watch, LIMITS.long, LIMITS.list),
    impact: {
      revenue: clean(impact.revenue, LIMITS.long),
      cost: clean(impact.cost, LIMITS.long),
      risk: clean(impact.risk, LIMITS.long),
    },
    tools: cleanList(o.tools, 40, 6),
    sprint: clean(o.sprint, LIMITS.long),
  };

  if (!xray.workflow) errors.push("workflow is missing");
  if (steps.length < LIMITS.stepsMin) errors.push(`needs at least ${LIMITS.stepsMin} steps, got ${steps.length}`);
  if (steps.length > LIMITS.stepsMax) errors.push(`needs at most ${LIMITS.stepsMax} steps, got ${steps.length}`);
  steps.forEach((s, i) => {
    if (!s.name) errors.push(`step ${i + 1} has no name`);
    if (!s.owner) errors.push(`step ${i + 1} owner must be software, ai or person`);
    if (!s.why) errors.push(`step ${i + 1} has no reason`);
  });
  const person = xray.steps.filter((s) => s.owner === "person").length;
  const ai = xray.steps.filter((s) => s.owner === "ai").length;
  if (person < 1) errors.push("at least one step must stay with a person (money, promises or exceptions)");
  if (ai > Math.floor(xray.steps.length / 2)) errors.push("AI may own at most half the steps; use plain software for rules and lookups");
  if (!xray.impact.revenue || !xray.impact.cost || !xray.impact.risk) errors.push("impact needs revenue, cost and risk");
  if (!xray.sprint) errors.push("sprint note is missing");
  if (xray.watch.length === 0) errors.push("watch needs at least one item");

  return { ok: errors.length === 0, xray: errors.length === 0 ? xray : null, errors };
}

/** Checks a visitor's description; returns an error message or null. */
export function checkInput(text: unknown): string | null {
  if (typeof text !== "string") return "Describe the task in a few sentences.";
  const t = text.trim();
  if (t.length < LIMITS.inputMin) return "Add a little more detail: who does it, what tools they use, what usually goes wrong.";
  if (t.length > LIMITS.inputMax) return `Keep it under ${LIMITS.inputMax} characters; one task is enough.`;
  return null;
}

// ---------- Samples (shown, clearly labelled, when the model can't run) ----------

const SAMPLES: { match: RegExp; xray: Xray }[] = [
  {
    match: /quot|rate|price|estimate/i,
    xray: {
      workflow: "Answering quote requests",
      steps: [
        { name: "Collect the request", owner: "software", why: "Picked up from the inbox or form, with attachments.", exceptions: ["Forwarded threads"] },
        { name: "Pull out the details", owner: "ai", why: "Quantities, places and dates are scattered and written in many ways.", exceptions: ["Photos of handwritten notes", "Missing quantities"] },
        { name: "Look up the rate", owner: "software", why: "Your rate sheet already holds the answer. No judgement needed.", exceptions: ["New routes or products"] },
        { name: "Draft the reply", owner: "ai", why: "A clear quote in your tone, with terms.", exceptions: [] },
        { name: "Approve discounts and large quotes", owner: "person", why: "A price is a promise. A person decides, with the margin shown.", exceptions: ["Regular customers asking for a deal"] },
        { name: "Log it and follow up", owner: "software", why: "Written to your CRM or sheet, with a reminder if there's no reply.", exceptions: [] },
      ],
      watch: ["Customers who write “same as last time”", "Rates that change without the sheet being updated"],
      impact: {
        revenue: "Faster quotes win more jobs that go to whoever answers first.",
        cost: "Hours of retyping each week back for the team.",
        risk: "Discounts always go past a person.",
      },
      tools: ["Email", "Your rate sheet", "Your CRM"],
      sprint: "Which requests break the pattern, and who knows how to price them today.",
    },
  },
  {
    match: /invoice|bill|tally|account|payable|reconcil/i,
    xray: {
      workflow: "Entering supplier invoices",
      steps: [
        { name: "Collect invoices", owner: "software", why: "From email and a shared folder, into one queue.", exceptions: ["Invoices sent on WhatsApp"] },
        { name: "Read each invoice", owner: "ai", why: "Layouts differ by supplier; some are photos.", exceptions: ["Blurry photos", "Credit notes"] },
        { name: "Match to the purchase order", owner: "software", why: "Amounts and item codes are compared by rules.", exceptions: ["Partial deliveries"] },
        { name: "Enter it in the books", owner: "software", why: "Posted to your accounting software, as your team does today.", exceptions: [] },
        { name: "Resolve mismatches", owner: "person", why: "Price or quantity differences need someone who knows the supplier.", exceptions: ["Price changes agreed by phone"] },
      ],
      watch: ["Duplicate invoices sent twice", "GST numbers that don't match the supplier record"],
      impact: {
        revenue: "Fewer missed early-payment discounts.",
        cost: "Most of the typing disappears from month end.",
        risk: "Every mismatch is shown to a person before payment.",
      },
      tools: ["Email", "Tally or your accounting software"],
      sprint: "How many invoice layouts you really receive, and which suppliers cause the most mismatches.",
    },
  },
  {
    match: /appoint|book|patient|clinic|schedul|reservation/i,
    xray: {
      workflow: "Booking and moving appointments",
      steps: [
        { name: "Receive the message", owner: "software", why: "From WhatsApp, calls logged by the desk, or the website.", exceptions: ["Voice notes"] },
        { name: "Understand the request", owner: "ai", why: "Book, move or cancel, for whom and when, in everyday language.", exceptions: ["Several family members in one message"] },
        { name: "Find free slots", owner: "software", why: "A lookup in your calendar with each person's hours.", exceptions: [] },
        { name: "Confirm and remind", owner: "software", why: "Scheduled confirmations and reminders with one-tap replies.", exceptions: [] },
        { name: "Anything urgent or sensitive", owner: "person", why: "Health worries and complaints go straight to your team.", exceptions: ["Messages that mention pain or emergencies"] },
      ],
      watch: ["Double bookings when the desk books by phone at the same time", "Dates like “next Tuesday”"],
      impact: {
        revenue: "Fewer no-shows and empty slots.",
        cost: "The desk stops living on the phone in the evenings.",
        risk: "Sensitive messages always reach a person quickly.",
      },
      tools: ["WhatsApp Business", "Your calendar"],
      sprint: "What share of messages are really about booking, and which ones must never be answered automatically.",
    },
  },
];

const GENERIC: Xray = {
  workflow: "Your workflow",
  steps: [
    { name: "Collect the work as it arrives", owner: "software", why: "Gathered from where it lands today into one queue.", exceptions: ["Things sent to personal phones"] },
    { name: "Understand each item", owner: "ai", why: "Free text, attachments and mixed languages need reading, not rules.", exceptions: ["Items with no context"] },
    { name: "Look things up", owner: "software", why: "Customer records, prices and stock are lookups.", exceptions: [] },
    { name: "Draft the response", owner: "ai", why: "A first draft in your tone, with the facts filled in.", exceptions: [] },
    { name: "Decide on anything that matters", owner: "person", why: "Money, promises and exceptions stay with your team.", exceptions: ["Rules that live in one person's head"] },
    { name: "Record what happened", owner: "software", why: "Written back to your tools, so nothing slips.", exceptions: [] },
  ],
  watch: ["The exceptions people handle without thinking", "Data kept in personal spreadsheets"],
  impact: {
    revenue: "Faster responses where speed wins business.",
    cost: "Time back from copying and chasing.",
    risk: "A person approves anything that matters.",
  },
  tools: ["Your current tools"],
  sprint: "Where the real exceptions are, and which step is worth building first.",
};

/** A labelled sample X-ray that fits the description as well as possible. */
export function sampleFor(text: string): Xray {
  return SAMPLES.find((s) => s.match.test(text))?.xray ?? GENERIC;
}

// ---------- Eval scoring (evals/run.ts) ----------

export interface EvalExpect {
  /** Words (any one is enough) that should appear among the tools, if the visitor named tools. */
  tools?: string[];
  /** Words (any one is enough) that should appear in a person step. */
  personAbout?: string[];
}

export interface EvalScore {
  pass: boolean;
  failures: string[];
}

const SWITCHING = /\b(switch(ing)? to|migrat\w*|replace (your|the) (system|software|tool)|move (to|off) (a )?new)\b/i;

export function scoreXray(x: Xray, expect: EvalExpect = {}): EvalScore {
  const failures: string[] = [];
  const checked = checkXray(x);
  failures.push(...checked.errors);
  if (!x.steps.some((s) => s.exceptions.length > 0) && x.watch.length === 0) failures.push("names no exception");
  const all = JSON.stringify(x);
  if (SWITCHING.test(all)) failures.push("suggests switching software");
  if (expect.tools?.length) {
    const tools = x.tools.join(" ").toLowerCase();
    if (!expect.tools.some((t) => tools.includes(t.toLowerCase()))) failures.push(`lost the tools mentioned (${expect.tools.join(", ")})`);
  }
  if (expect.personAbout?.length) {
    const person = x.steps
      .filter((s) => s.owner === "person")
      .map((s) => `${s.name} ${s.why}`)
      .join(" ")
      .toLowerCase();
    if (!expect.personAbout.some((w) => person.includes(w.toLowerCase()))) failures.push(`no person step about ${expect.personAbout.join("/")}`);
  }
  return { pass: failures.length === 0, failures };
}
