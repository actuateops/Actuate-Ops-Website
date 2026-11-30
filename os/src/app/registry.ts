// The app's side of each product: its pages, settings tabs, set-up step,
// import and export lists, help, WhatsApp simulator examples, billing
// wording and where its records open. Each product's entry is in its pages
// folder (src/pages/<id>/product.tsx), listed in src/products.ts. Shared
// pages read the install's entry with uiOf() or useUi() and never name a
// product. A core ("clinic", src/pages/clinic/core.tsx) adds its parts to
// every product with that capability, and the product's own come first.

import type { ReactNode } from "react";
import { hasCapability, productOf, type ProductDef } from "../../shared/products.ts";
import type { TabDef } from "../components/Tabs.tsx";
import type { SettingsData } from "../pages/shared/settings-kit.tsx";
import type { ProductRoute } from "./page.tsx";

/** A message the WhatsApp simulator offers as an example, with an optional file to attach. */
export interface Preset {
  text: string;
  file?: () => File;
}

/** What the simulator knows when it offers examples: today, the next day the business is open, and the open chat's record. */
export interface PresetContext {
  today: string;
  /** "Monday": the next day after today, skipping Sunday. */
  nextDay: string;
  about: { entity?: string; title?: string; data: Record<string, unknown> } | null;
}

/** Where a kind of record opens, so search, the queue and chats can link straight to it. */
export type LinkFn = (id: string, rec?: { parent_id?: string | null; day?: string | null }) => string | null;

export interface SettingsTab {
  id: string;
  label: string;
  panel: (d: SettingsData) => ReactNode;
}

export interface UiProduct {
  id: string;
  /** Pages inside the app's frame. "" is Today. */
  routes?: ProductRoute[];
  /** Pages anyone with the link opens, outside the frame (/p/..., /book). Paths must be unique across products. */
  publicRoutes?: ProductRoute[];
  /** Settings tabs of its own, after Team. */
  settingsTabs?: SettingsTab[];
  /** Set-up's "Your records" step: what to add first, with links to where. */
  setup?: { text: string; links: [string, string][] };
  /** Settings → Data: one kind of record per spreadsheet, and the lists that can be imported. [entity, label]. */
  exports?: [string, string][];
  imports?: [string, string][];
  /** Help: how its parts work. [heading, text]. */
  help?: [string, string][];
  /** The WhatsApp simulator's examples. */
  presets?: (ctx: PresetContext) => Preset[];
  /** What the simulator says after each pipeline outcome it adds. */
  outcomes?: Record<string, string>;
  billing?: {
    /** The kind of record invoices are for (the "Billed to" search). Without one, a name is typed. */
    party?: string;
    /** The Billing page's line under its title. */
    sub?: string;
    /** More tabs beside Invoices and Payments received. */
    tabs?: TabDef[];
    /** A third line on the chart for money paid out, by this name. */
    spent?: string;
  };
  /** Where its records open, by kind. */
  links?: Record<string, LinkFn>;
  /** Business details: a review link field, with this hint. */
  reviewLink?: string;
  /** The team: link a person to one of these records (a dentist), so their own work starts with them. */
  teamLink?: { entity: string; label: string; placeholder: string; hint: string };
  /** Settings → AI and WhatsApp: names for its AI tasks, by task name. */
  aiTasks?: Record<string, string>;
}

/** A core's parts, for every product with its capability. */
export interface UiCore extends Omit<UiProduct, "id"> {
  capability: string;
}

/** An install's entry, with its cores' parts merged in. */
export interface UiInstalled extends Required<Omit<UiProduct, "billing" | "reviewLink" | "teamLink" | "setup" | "presets">> {
  def: ProductDef;
  setup: { text: string; links: [string, string][] } | null;
  presets: ((ctx: PresetContext) => Preset[]) | null;
  billing: NonNullable<UiProduct["billing"]>;
  reviewLink: string | null;
  teamLink: UiProduct["teamLink"] | null;
}

const products = new Map<string, UiProduct>();
const cores: UiCore[] = [];
const merged = new Map<string, UiInstalled>();
let active: string | null = null;

/** Called once by src/products.ts with every product's entry. */
export function registerUi(list: UiProduct[], coreList: UiCore[]): void {
  // Each call replaces the last, so a hot reload doesn't add a core twice.
  products.clear();
  cores.length = 0;
  for (const p of list) products.set(p.id, p);
  cores.push(...coreList);
  merged.clear();
}

/** Every product's and core's public pages: the router lists them before it knows the install's product. */
export const allPublicRoutes = (): ProductRoute[] => {
  const seen = new Set<string>();
  return [...cores, ...products.values()].flatMap((p) => p.publicRoutes ?? []).filter((r) => (seen.has(r.path) ? false : (seen.add(r.path), true)));
};

const byPath = (lists: (ProductRoute[] | undefined)[]) => {
  const seen = new Set<string>();
  return lists.flatMap((l) => l ?? []).filter((r) => (seen.has(r.path) ? false : (seen.add(r.path), true)));
};

/** The install's entry: the product's own parts first, then its cores'. A product nobody registered gets a placeholder Today. */
export function uiOf(id: string): UiInstalled {
  const hit = merged.get(id);
  if (hit) return hit;
  const def = productOf(id);
  const p = products.get(def.id) ?? { id: def.id };
  const mine = cores.filter((c) => hasCapability(def, c.capability));
  const all = [p, ...mine];
  const first = <K extends Exclude<keyof UiProduct, "id">>(k: K) => all.map((x) => x[k]).find((v) => v !== undefined) as UiProduct[K];
  const out: UiInstalled = {
    id: def.id,
    def,
    routes: byPath(all.map((x) => x.routes)),
    publicRoutes: byPath(all.map((x) => x.publicRoutes)),
    settingsTabs: byId(all.map((x) => x.settingsTabs)),
    setup: first("setup") ?? null,
    exports: first("exports") ?? [],
    imports: first("imports") ?? [],
    help: first("help") ?? [],
    presets: first("presets") ?? null,
    outcomes: Object.assign({}, ...[...all].reverse().map((x) => x.outcomes ?? {})),
    billing: Object.assign({}, ...[...all].reverse().map((x) => x.billing ?? {})),
    links: Object.assign({}, ...[...all].reverse().map((x) => x.links ?? {})),
    reviewLink: first("reviewLink") ?? null,
    teamLink: first("teamLink") ?? null,
    aiTasks: Object.assign({}, ...[...all].reverse().map((x) => x.aiTasks ?? {})),
  };
  if (products.size) merged.set(id, out);
  return out;
}

function byId(lists: (SettingsTab[] | undefined)[]): SettingsTab[] {
  const seen = new Set<string>();
  return lists.flatMap((l) => l ?? []).filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
}

/** The app: which product linkTo() answers for (set once boot has loaded). */
export function setUiProduct(id: string | null): void {
  active = id;
}

/** Where a record opens on this install, or null. */
export function linkTo(entity: string | null | undefined, id: string | null | undefined, rec?: { parent_id?: string | null; day?: string | null }): string | null {
  if (!entity || !id) return null;
  if (entity === "invoice") return `/billing/${id}`;
  const fn = active ? uiOf(active).links[entity] : undefined;
  return fn ? fn(id, rec) : null;
}

