// The site as chapters: a short home page, then one page per question a
// visitor brings. Used by the prototype shells (lib/proto.ts) for the menu,
// breadcrumbs, the "Next chapter" card and the home page's chapter cards.

import { TALK, WAYS } from "./home.ts";
import { INDUSTRIES_PAGE } from "./industries.ts";

export type ChapterKey = "for" | "how" | "examples" | "about" | "talk";
export type Current = ChapterKey | "home";

export interface Chapter {
  key: ChapterKey;
  /** In the menu and breadcrumbs. */
  label: string;
  /** In the phone tab bar, where space is tight. */
  short: string;
  /** One line under the label: what the visitor finds there. */
  sub: string;
  path: string;
  /** The page's h1. */
  title: string;
  lede: string;
}

export const HOME = {
  label: "Home",
  appLabel: "Start here",
  short: "Start",
  sub: "What we do and why it works",
};

export const CHAPTERS: Chapter[] = [
  {
    key: "for",
    label: "Who we help",
    short: "Industries",
    sub: "The busywork we fix, by line of work",
    path: "/for",
    title: INDUSTRIES_PAGE.title,
    lede: INDUSTRIES_PAGE.body,
  },
  {
    key: "how",
    label: "How we work",
    short: "Process",
    sub: "The steps, the Sprint and the pilot",
    path: "/how",
    title: "How we work.",
    lede: `The six steps from your messy workflow to a system you trust, the two ways to start, and what you keep at the end. ${WAYS.body}`,
  },
  {
    key: "examples",
    label: "Examples",
    short: "Examples",
    sub: "Worked examples, start to finish",
    path: "/examples",
    title: "Examples.",
    lede: "Each example follows one workflow from start to finish: where AI belongs in it, how it was tested, and what it's worth. They're illustrative, not client work.",
  },
  {
    key: "about",
    label: "About us",
    short: "Team",
    sub: "The three people you'll work with",
    path: "/about",
    title: "The people you'll work with.",
    lede: "Who we are, what we've done before, and the questions owners ask before they trust us with their work.",
  },
  {
    key: "talk",
    label: "Talk to us",
    short: "Talk",
    sub: "Four quick fields, or a WhatsApp message",
    path: "/talk",
    title: "Talk to us.",
    lede: TALK.body,
  },
];

/** The chapters shown in the menu; "Talk to us" has its own button. */
export const MENU = CHAPTERS.filter((c) => c.key !== "talk");

export const chapter = (key: ChapterKey) => CHAPTERS.find((c) => c.key === key)!;

/** The guided path: each chapter's "Next" card points at the following one. */
export const nextChapter = (key: ChapterKey): Chapter | undefined => CHAPTERS[CHAPTERS.findIndex((c) => c.key === key) + 1];

/** "02 of 05" for a chapter. */
export const chapterNumber = (key: ChapterKey) => {
  const i = CHAPTERS.findIndex((c) => c.key === key);
  return `${String(i + 1).padStart(2, "0")} of ${String(CHAPTERS.length).padStart(2, "0")}`;
};

/** Where to start, offered under the home page headline. */
export const DOORS = [
  { key: "for" as const, label: "Is this for my business?", sub: "The busywork we fix, by line of work" },
  { key: "how" as const, label: "How do you work?", sub: "Two weeks to know, thirty days to prove" },
  { key: "talk" as const, label: "I'm ready to talk", sub: "Four quick fields, or a WhatsApp message", primary: true },
];

/** What happens after someone gets in touch (the Talk page). */
export const TALK_STEPS = [
  { title: "You tell us about one task", body: "Four quick fields, or a WhatsApp message if you'd rather." },
  { title: "We reply by email", body: "Usually within two working days, to set up a short call." },
  { title: "A short call", body: "We ask about the work and tell you honestly whether there's a workflow worth rebuilding." },
  { title: "The Sprint, if it fits", body: "Two weeks with your team. Free for founding clients." },
];

/** How the FAQ splits across the chapters, by question. */
export const FAQ_BY_CHAPTER = {
  how: ["What does it cost?", "What happens when it gets something wrong?", "Which AI do you use?", "Do we have to change our software?"],
  about: ["Will this replace my team?", "What about our data?", "Do you work outside Bengaluru?"],
};
