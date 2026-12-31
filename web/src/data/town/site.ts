// The town site's shared words and places: menu, main action, the buildings
// ("stops") and the footer. Words come from docs/redesign/mockups/shared/content.js
// (placeholder copy, used as written). Brand facts (name, email, WhatsApp) come
// from the old data/site.ts so there is one source for them.
//
// Style for every word: British English, sentence case, no em dashes, no
// exclamation marks, "we" voice. Sample figures always carry a "Sample" label.
import { BRAND, WHATSAPP, whatsappHref } from "../site.ts";

export { BRAND, WHATSAPP, whatsappHref };

/** Menu items. "Home" is always present and marked on the home page. */
export type NavId = "home" | "services" | "ai-os" | "how" | "work" | "about";
/** What a page passes as `current`: a menu item, the main action, or nothing. */
export type Current = NavId | "talk" | "none";

export const NAV: { id: NavId; label: string; href: string }[] = [
  { id: "home", label: "Home", href: "/" },
  { id: "services", label: "Services", href: "/services" },
  { id: "ai-os", label: "Your AI OS", href: "/ai-os" },
  { id: "how", label: "How we work", href: "/how" },
  { id: "work", label: "Work", href: "/work" },
  { id: "about", label: "About us", href: "/about" },
];

/** The one main action, on every page. */
export const CTA = { id: "talk" as const, label: "Talk to us", href: "/talk" };

/** Section colour sheets (tokens --sheet-<name> and --ink-<name>). */
export type Sheet = "terracotta" | "mustard" | "sage" | "ink" | "pink";
export const SHEETS: Sheet[] = ["terracotta", "mustard", "sage", "ink", "pink"];

export type StopId = "home" | "build" | "grow" | "design" | "data" | "care" | "aios" | "how" | "work" | "about" | "talk";

export interface Stop {
  id: StopId;
  /** The building's name, shown in tips, the mini-map and breadcrumbs. */
  name: string;
  /** A one-word name for tight places (the phone bottom bar). */
  short: string;
  href: string;
  /** One line on what you find there (the tip under the name). */
  line: string;
  /** The building's main colour (its riso ink). */
  color: string;
  /** The section colour sheet that belongs to this place. */
  sheet: Sheet;
  /** The menu item this place sits under. */
  nav: NavId | "talk";
}

// Order = reading order of the town (and the mini-map's tab order).
export const STOPS: Stop[] = [
  { id: "home", name: "Town square", short: "Home", href: "/", line: "IT services, built with AI", color: "#b8492b", sheet: "terracotta", nav: "home" },
  { id: "build", name: "Build studio", short: "Build", href: "/services/build", line: "Websites, stores and apps your customers enjoy using.", color: "#e3a940", sheet: "mustard", nav: "services" },
  { id: "grow", name: "Growth tower", short: "Grow", href: "/services/grow", line: "Get found, get chosen, get the enquiry.", color: "#6e9bae", sheet: "ink", nav: "services" },
  { id: "design", name: "Design atelier", short: "Design", href: "/services/design", line: "A look and feel people remember.", color: "#e3a39b", sheet: "pink", nav: "services" },
  { id: "data", name: "Data observatory", short: "Data", href: "/services/data", line: "See your business on one screen.", color: "#93a9cf", sheet: "ink", nav: "services" },
  { id: "care", name: "Care depot", short: "Care", href: "/services/care", line: "We keep it running, safe and up to date.", color: "#93ab84", sheet: "sage", nav: "services" },
  { id: "aios", name: "AI OS works", short: "AI OS", href: "/ai-os", line: "Pick your business and see your own system", color: "#24375e", sheet: "terracotta", nav: "ai-os" },
  { id: "how", name: "How-we-work road", short: "How", href: "/how", line: "Sprint, pilot, partner", color: "#ebbcab", sheet: "pink", nav: "how" },
  { id: "work", name: "Work gallery", short: "Work", href: "/work", line: "A real case study, told without the client's name.", color: "#efe0c0", sheet: "mustard", nav: "work" },
  { id: "about", name: "About house", short: "About", href: "/about", line: "You work with us, directly.", color: "#d98a6a", sheet: "terracotta", nav: "about" },
  { id: "talk", name: "Front office", short: "Talk", href: "/talk", line: "Tell us what you want to build.", color: "#3f5f96", sheet: "ink", nav: "talk" },
];

const byId = new Map(STOPS.map((s) => [s.id, s]));
/** One stop by id (throws on a typo so pages fail at build time). */
export function stop(id: StopId): Stop {
  const s = byId.get(id);
  if (!s) throw new Error(`Unknown stop: ${id}`);
  return s;
}
/** "01" to "10": the stop's number in the town (Town square is 00). */
export const stopNumber = (id: StopId) => String(STOPS.findIndex((s) => s.id === id)).padStart(2, "0");

/** The stop a menu item points at, for marking "You are here". */
export const STOP_FOR_NAV: Record<Current, StopId | undefined> = {
  home: "home",
  services: undefined,
  "ai-os": "aios",
  how: "how",
  work: "work",
  about: "about",
  talk: "talk",
  none: undefined,
};

/** The posts along the How-we-work road (from content.js how.stages). */
export const MILESTONES = [
  { number: "01", name: "Sprint" },
  { number: "02", name: "Pilot" },
  { number: "03", name: "Partner" },
];

export const FOOTER = {
  line: "Actuate Ops · IT services, built with AI · Bengaluru, India",
};

/** Words for the shared pieces of the frame (header, mini-map, hero controls). */
export const FRAME = {
  skip: "Skip to content",
  crumbLabel: "You are here",
  townCrumb: "Town",
  menu: "Menu",
  townMapLabel: "Town map",
  townNavLabel: "The town: each building opens its page",
  townMapHelp: "Click to go there",
  hereLabel: "You are here:",
  open: "Open",
  pauseMotion: "Pause motion",
  pauseHelp: "Stops the moving parts of the town for this visit.",
  heroHint: "Click or tap a building to visit it",
};
