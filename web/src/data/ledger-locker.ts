// The Ledger Locker case study (/examples/ledger-locker). Every
// word on the page lives in ledger-locker.json; this module types it and
// adds a few lookups. Rules for this content (confidentiality, honesty) are
// in .kiro/steering/case-study-rules.md: no client names, no amounts, and
// nothing that says the product was built or launched.

import raw from "./ledger-locker.json";

export interface Option {
  id: string;
  name: string;
  whereItWorks: string;
  tradeOff: string;
}
export interface Decision {
  title: string;
  question: string;
  options: Option[];
  choiceId: string;
  why: string[];
  chooseDifferently: string;
  note: string;
}
export interface FlipCard {
  title: string;
  question: string;
  choice: string;
  why: string;
  alsoConsidered: string[];
}
export interface Stop {
  id: string;
  title: string;
  text: string;
  decisionIds: string[];
}
export interface CostItem {
  name: string;
  type: "fixed" | "usage";
  forgotten?: boolean;
}
export interface CostGroup {
  id: string;
  title: string;
  items: CostItem[];
}
export interface CurveModel {
  fixedUnits: number;
  usageUnitsPerBusiness: number;
  normalizeAtBusinesses: number;
}
export interface MachineZone {
  name: string;
  parent: string | null;
  does: string;
  how: string[];
  decisionIds: string[];
  costs: string[];
}
export interface MachinePart {
  name: string;
  caption: string;
  zone: string;
  does: string;
  how: string[];
  note?: string;
  why?: { label: string; text: string };
  decisionIds: string[];
  costs: string[];
}

/** The interface labels the page uses (tested to exist in the JSON). */
export const LABEL_KEYS = [
  "caseStudy", "found", "suggested", "methodLabel", "flipHeading", "readingTime", "sections", "pickPrompt",
  "whereItWorks", "tradeOff", "seeChoice", "ourChoice", "chooseDifferently", "alsoConsidered", "flipOpen",
  "flipBack", "whyItMatters", "filterLabel", "filterAll", "seeDecision", "curveTable", "curveOutOf",
  "curveBusinesses", "readCaseStudy", "examplesCard", "backToExamples",
] as const;
export const HEADING_KEYS = [
  "how", "inside", "connected", "why", "costs", "journey", "partsAtWork", "decisionsBehind", "where", "allParts", "allStops",
] as const;
/** Single labels in the machine block. */
export const MACHINE_LABEL_KEYS = [
  "wholeMachine", "zoomOut", "open", "clickToOpen", "clickToClose", "partsInside", "connectedTo", "play", "pause",
  "back", "next", "stop", "of",
] as const;
type LabelKey = (typeof LABEL_KEYS)[number];
type HeadingKey = (typeof HEADING_KEYS)[number];

interface Section {
  id: string;
  number: number;
  eyebrow: string;
  heading: string;
  [key: string]: unknown;
}

export interface CaseStudy {
  meta: {
    slug: string;
    /** The product's name in this case study. */
    name: string;
    title: string;
    subtitle: string;
    role: string;
    roleDetail: string;
    tags: string[];
    readingTimeMinutes: number;
  };
  sections: Section[];
  decisions: Record<string, Decision>;
  flipCards: Record<string, FlipCard>;
  billJourney: { stops: Stop[]; behindEveryStop: { title: string; text: string; decisionIds: string[] } };
  documents: { title: string; items: string[] }[];
  costMap: {
    legend: { fixed: string; usage: string; forgotten: string };
    groups: CostGroup[];
    possibleHeading: string;
    possible: string[];
    outsideHeading: string;
    outside: string[];
  };
  costCurve: {
    title: string;
    explanation: string;
    axisLabel: string;
    sliderLabel: string;
    stops: number[];
    model: CurveModel;
    formula: string;
    splitLabel: { fixed: string; usage: string };
    illustrativeNote: string;
  };
  stages: { name: string; phase: "before-code" | "build"; text: string }[];
  stagePhaseLabels: Record<"before-code" | "build", string>;
  labels: Record<LabelKey, string>;
  machine: {
    modes: { explore: string; bill: string };
    hints: { explore: string; bill: string };
    start: { kicker: string; title: string; text: string };
    legend: Record<"part" | "outside" | "selected" | "flow", string>;
    headings: Record<HeadingKey, string>;
    zones: Record<string, MachineZone>;
    parts: Record<string, MachinePart>;
    pipes: string[];
    stops: Record<string, { parts: string[]; path: string[] }>;
    [label: string]: unknown;
  };
}

export const CASE = raw as CaseStudy;

/** A section by id, with its own fields typed by the caller. */
export const section = <T = Record<string, unknown>>(id: string) => {
  const s = CASE.sections.find((x) => x.id === id);
  if (!s) throw new Error(`No case study section "${id}"`);
  return s as Section & T;
};

/** A string label from the machine block (play, next, zoomOut...). */
export const mlabel = (key: (typeof MACHINE_LABEL_KEYS)[number]) => String(CASE.machine[key] ?? "");

/** Every cost item by name, with the stage it belongs to. */
export const COST_INDEX = new Map(
  CASE.costMap.groups.flatMap((g) => g.items.map((i) => [i.name, { ...i, stage: g.title }] as const)),
);

/** A decision or a flip card, summarised the same way: title, our choice, one line why, what else we weighed. */
export function choiceSummary(id: string) {
  const d = CASE.decisions[id];
  if (d) {
    const chosen = d.options.find((o) => o.id === d.choiceId)!;
    return {
      id,
      anchor: `decision-${id}`,
      title: d.title,
      choice: chosen.name,
      line: chosen.whereItWorks,
      also: d.options.filter((o) => o.id !== d.choiceId).map((o) => o.name),
    };
  }
  const f = CASE.flipCards[id];
  if (f) {
    return { id, anchor: `decision-${id}`, title: f.title, choice: f.choice, line: f.why.split(". ")[0]!.replace(/\.?$/, "."), also: f.alsoConsidered };
  }
  throw new Error(`No decision or flip card "${id}"`);
}

/** Pipes are named "a-b": the two parts they join. */
export const pipeEnds = (pipe: string) => pipe.split("-") as [string, string];

/** The parts a zone holds, including those in zones inside it. */
export function membersOf(zone: string): string[] {
  const { parts, zones } = CASE.machine;
  return Object.keys(parts).filter((p) => {
    let z: string | null = parts[p]!.zone;
    while (z) {
      if (z === zone) return true;
      z = zones[z]?.parent ?? null;
    }
    return false;
  });
}
