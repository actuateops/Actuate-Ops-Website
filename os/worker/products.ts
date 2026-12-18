// The server side of each product: everything the platform runs for it,
// registered in worker/products/index.ts (one folder per product). Shared
// code asks serverOf(env) for the install's product and never names one.
//
// A product with a capability ("clinic") also gets that core's parts (its
// API at /api/clinic/, settings, jobs, actions, hooks and public pages),
// with its own added after them. A product nobody registered, or one that
// leaves a part out, gets the safe default: a handover reply on WhatsApp, no
// jobs, no settings, an empty site block, demo users for its roles. Never
// another product's behaviour.
//
// This file imports no product (the list imports it), so it can't start a
// cycle.

import type { Hono } from "hono";
import type { Brand, Business } from "../shared/api.ts";
import type { LocalNow } from "../shared/dates.ts";
import { phone as phoneText } from "../shared/format.ts";
import { hasCapability, productOf, type ProductDef } from "../shared/products.ts";
import type { Rec } from "../shared/schema.ts";
import type { AskContext, MePage, SiteAnswer, SiteContent } from "../shared/site.ts";
import type { AppEnv, Ctx } from "./context.ts";
import type { Env } from "./env.ts";
import type { FileRow } from "./files.ts";
import type { Hooks } from "./hooks.ts";
import { HttpError } from "./http.ts";
import { respond, say, type Conv, type Inbound } from "./messaging.ts";
import { seedUsers } from "./seed/kit.ts";
import { brandOf, firstName } from "./settings.ts";

// ---------- What a product provides ----------

/** A scheduled job. The cron runs every hour; `due` says whether this hour's run includes it. */
export interface JobDef {
  id: string;
  label: string;
  /** When it runs, as Settings → Scheduled says it. */
  when: string;
  due: (now: LocalNow) => boolean;
  /** Does the work: the number of messages or items it made. */
  run: (env: Env) => Promise<number>;
}

/** A setting the owner edits: PUT /api/admin/settings/<key> checks it, GET /api/admin/settings returns it under <key>. */
export interface SettingDef {
  key: string;
  /** The value with its defaults. */
  read: (env: Env) => Promise<unknown>;
  /** Cleans what's sent, or throws a 400 with the reason. */
  validate: (env: Env, v: Record<string, unknown>) => unknown | Promise<unknown>;
}

/** A WhatsApp message (or one from the simulator). */
export interface IncomingMessage extends Inbound {
  /** The simulator sends a file's bytes directly. */
  bytes?: ArrayBuffer;
}

/** What happens when a message arrives (the message is already saved): the outcome, e.g. "offer", "handover". */
export type InboundFn = (env: Env, conv: Conv, m: IncomingMessage, file: FileRow | null) => Promise<string>;

/** What an approved (or automatic) reply does when it's sent, by the action's type: "book", "rsvp"... */
export type ActionFn = (env: Env, conv: Conv, action: Record<string, unknown>, by: string | null) => Promise<void>;

/** A website assistant's answer before any AI rewording. */
export interface SiteDraft extends SiteAnswer {
  context: AskContext;
  /** False when the rules couldn't answer and handed it to a person. */
  answered: boolean;
  lang: "en" | "hi";
}

/** Whose page the customer area opens, from a link sent to their WhatsApp. */
export interface PersonDef {
  /** The kind of record: "patient", "client", "customer". */
  entity: string;
  /** A status that means no page any more (a client who "left"). */
  goneStatus?: string;
  /** The name their page greets them by, when it isn't the record's name (a firm's contact person). */
  greet?: (data: Record<string, unknown>) => string;
  /** Something that cancels old links when it changes (a client's portal key). */
  key?: (data: Record<string, unknown>) => string;
  /** Gets the record ready before a link is made (a client gets a portal key). */
  prepare?: (env: Env, rec: Rec<Record<string, unknown>>) => Promise<Rec<Record<string, unknown>>>;
}

/** Someone a customer page is for. */
export interface Person {
  entity: string;
  id: string;
  name: string;
  first: string;
  phone: string;
  language: string;
  /** What cancels old links when it changes (CA OS: the portal key). */
  key: string;
}

/** The words for one kind of website lead: the team's queue item, the reply, and a hint. */
export interface LeadText {
  title: (name: string) => string;
  reply: string;
  hint: string;
}

/** A customer page's own part; the platform adds the brand, contact, expiry and suggestions. */
export type MeBody = Omit<MePage, "brand" | "contact" | "expires" | "suggestions">;

/** The website and customer area. Everything is optional: without it, the site shows the shared parts only. */
export interface WebParts {
  /** Things to ask first. */
  suggestions?: (env: Env, business: Business) => string[];
  /** Live data for GET /api/public/site, under the product's id. */
  live?: (env: Env, site: SiteContent, business: Business) => Promise<unknown>;
  /** The content before the owner writes any. `base` has the shared fields, all empty. */
  defaults?: (env: Env, base: SiteContent, brand: Brand, business: Business) => SiteContent;
  /** Checks the product's own fields of what the owner saves, writing them onto `out`. */
  clean?: (env: Env, pick: (k: keyof SiteContent) => unknown, out: SiteContent) => Promise<void> | void;
  /** The assistant: one turn, from the rules (AI rewords it when it's on). */
  ask?: (env: Env, site: SiteContent, text: string, ctx: AskContext) => Promise<SiteDraft>;
  /** Facts the AI may use, besides the FAQs, when it rewords an answer. */
  facts?: (env: Env, site: SiteContent) => Promise<string[]>;
  /** What the AI must never do in this product's answers. */
  guard?: string;
  /** Answers a question about someone's own records from their page, or null to pass it to a person. */
  own?: (env: Env, page: MePage, text: string, site: SiteContent) => Promise<SiteAnswer | null>;
  person?: PersonDef;
  /** The product's part of someone's own page. */
  page?: (env: Env, person: Person, expires: string) => Promise<MeBody>;
  /** Things to ask on someone's own page. */
  meSuggestions?: string[];
  /** The shared customer-page routes only show a locked page: anything that changes a record needs the product's own second check (OB/GYN asks for her date of birth). */
  pageLocked?: boolean;
  /** The wording for each of the product's lead kinds (its pack lists them). */
  leads?: Record<string, LeadText>;
  /** More routes under /api/public/site/ (each answers only on this product's installs). */
  siteRoutes?: Hono<AppEnv>;
  /** More routes under /api/public/me/, each starting /:token/. */
  meRoutes?: Hono<AppEnv>;
}

export interface ServerProduct {
  /** As PRODUCT names it, and as its pack (shared/products/<id>/) does. */
  id: string;
  /** Its API, at /api/<id>/, answering only on its installs. */
  router?: Hono<AppEnv>;
  settings?: SettingDef[];
  /** Demo installs: the day's records, users (ids u_demo_<role>, worker/seed/kit.ts seedUsers) and business details. */
  seed?: (env: Env) => Promise<void>;
  /** Demo installs: the website's content. */
  demoSite?: SiteContent;
  /** Demo installs: sample WhatsApp conversations, run through the real pipeline after the seed. */
  chats?: (env: Env) => Promise<void>;
  /** Demo installs: audit actions (by prefix) the seed writes on purpose, e.g. a timeline, kept when the seed's own audit trail is cleared. */
  keepAudit?: string[];
  jobs?: JobDef[];
  inbound?: InboundFn;
  actions?: Record<string, ActionFn>;
  /** Rules for generic writes (/api/r/<entity>) to its own records. */
  hooks?: Record<string, Hooks>;
  /** Records global search looks in, in order. */
  search?: string[];
  /** What the WhatsApp inbox shows beside a chat linked to one of its records, by kind: a patient's next visit. */
  about?: Record<string, (env: Env, rec: Rec<Record<string, unknown>>) => Promise<Record<string, unknown>>>;
  web?: WebParts;
  /** More routes under /api/public/ (each answers only on its installs). Paths must not be another product's. */
  publicRoutes?: Hono<AppEnv>;
  /** Its own checks on bills, wherever they're issued or paid (worker/billing.ts). */
  billing?: BillingRules;
}

/** A product's own rules on bills: each throws an HttpError with the reason to refuse. */
export interface BillingRules {
  /** Before an invoice is issued. */
  issue?: (env: Env, inv: Rec<Record<string, unknown>>) => Promise<void>;
  /** Before a payment against an invoice is recorded (`payment` has the amount, mode and the rest as sent). */
  payment?: (env: Env, inv: Rec<Record<string, unknown>>, payment: Record<string, unknown>) => Promise<void>;
}

/** A shared core ("clinic"), for every product with that capability. */
export interface ServerCore extends Pick<ServerProduct, "router" | "settings" | "jobs" | "actions" | "hooks" | "about" | "web" | "publicRoutes"> {
  capability: string;
}

// ---------- The registry ----------

/** An install's product, with its cores' parts and the defaults filled in. */
export interface Installed {
  id: string;
  def: ProductDef;
  /** Registered (a product nobody registered gets the safe defaults only). */
  known: boolean;
  settings: SettingDef[];
  jobs: JobDef[];
  inbound: InboundFn;
  actions: Record<string, ActionFn>;
  hooks: Record<string, Hooks>;
  search: string[];
  about: NonNullable<ServerProduct["about"]>;
  seed: (env: Env) => Promise<void>;
  demoSite: SiteContent | null;
  chats: ((env: Env) => Promise<void>) | null;
  keepAudit: string[];
  web: Omit<WebParts, "siteRoutes" | "meRoutes">;
  billing: BillingRules;
}

const products = new Map<string, ServerProduct>();
const cores: ServerCore[] = [];
const installed = new Map<string, Installed>();

/** Paths under /api/ that no product may take as its id. */
export const RESERVED = ["auth", "boot", "brand", "r", "import", "export", "search", "admin", "queue", "counts", "conversations", "messages", "simulate", "whatsapp", "billing", "public", "files"];

/**
 * Called by worker/index.ts with worker/products/index.ts's lists. Each call
 * replaces the last, so the dev server's hot reload (which runs index.ts
 * again in the same isolate) registers the same products afresh.
 */
export function registerProducts(list: ServerProduct[], coreList: ServerCore[]): void {
  products.clear();
  cores.length = 0;
  for (const c of coreList) {
    if (RESERVED.includes(c.capability)) throw new Error(`A core can't be called "${c.capability}": /api/${c.capability} is taken.`);
    cores.push(c);
  }
  for (const p of list) {
    if (products.has(p.id)) throw new Error(`Two products in the list are registered as "${p.id}".`);
    if (RESERVED.includes(p.id) || cores.some((c) => c.capability === p.id)) throw new Error(`A product can't be called "${p.id}": /api/${p.id} is taken.`);
    products.set(p.id, p);
  }
  installed.clear();
}

export const registeredProducts = (): ServerProduct[] => [...products.values()];
export const registeredCores = (): ServerCore[] => [...cores];

/** The cores a product runs on. */
export const coresOf = (def: ProductDef): ServerCore[] => cores.filter((c) => hasCapability(def, c.capability));

/** The install's product (or a product id's), as the platform runs it. */
export function serverOf(envOrId: Env | string): Installed {
  const id = typeof envOrId === "string" ? envOrId : envOrId.PRODUCT;
  const hit = installed.get(id);
  if (hit) return hit;
  const def = productOf(id);
  const p = products.get(def.id);
  const mine = coresOf(def);
  const out: Installed = {
    id: def.id,
    def,
    known: !!p,
    settings: [...mine.flatMap((c) => c.settings ?? []), ...(p?.settings ?? [])],
    jobs: [...mine.flatMap((c) => c.jobs ?? []), ...(p?.jobs ?? [])],
    inbound: p?.inbound ?? handoverInbound,
    actions: Object.assign({}, ...mine.map((c) => c.actions ?? {}), p?.actions ?? {}),
    hooks: Object.assign({}, ...mine.map((c) => c.hooks ?? {}), p?.hooks ?? {}),
    search: p?.search ?? [],
    about: Object.assign({}, ...mine.map((c) => c.about ?? {}), p?.about ?? {}),
    seed: p?.seed ?? defaultSeed,
    demoSite: p?.demoSite ?? null,
    chats: p?.chats ?? null,
    keepAudit: p?.keepAudit ?? [],
    web: Object.assign({}, ...mine.map((c) => withoutRoutes(c.web)), withoutRoutes(p?.web)),
    billing: p?.billing ?? {},
  };
  if (products.size) installed.set(id, out);
  return out;
}

function withoutRoutes(w: WebParts | undefined): Omit<WebParts, "siteRoutes" | "meRoutes"> {
  if (!w) return {};
  const { siteRoutes: _s, meRoutes: _m, ...rest } = w;
  return rest;
}

/** Every setting key any registered product has (the settings GET sends null for other products' keys). */
export function allSettingKeys(): string[] {
  const keys = [...cores.flatMap((c) => c.settings ?? []), ...registeredProducts().flatMap((p) => p.settings ?? [])].map((s) => s.key);
  return [...new Set(keys)];
}

/**
 * Adds a sub-app's routes under `base`, each answering only on installs
 * `allow` accepts (a 404 elsewhere, like any product route). Use plain
 * routes in it, not middleware.
 */
export function mountGuarded(app: Hono<AppEnv>, base: string, sub: Hono<AppEnv>, allow: (env: Env) => boolean): void {
  for (const r of sub.routes) {
    const path = r.path === "/" ? base : `${base}${r.path}`;
    app.on(r.method, path, async (c: Ctx, next: () => Promise<void>) => {
      if (!allow(c.env)) throw new HttpError(404, "Not found.");
      return r.handler(c, next);
    });
  }
}

// ---------- The defaults ----------

/** A product without its own WhatsApp pipeline: every message goes to a person, with a holding reply drafted. */
export async function handoverInbound(env: Env, conv: Conv, m: IncomingMessage, file: FileRow | null): Promise<string> {
  const p = productOf(env.PRODUCT);
  const brand = await brandOf(env);
  const who = conv.name || phoneText(conv.phone);
  const name = firstName(conv.name);
  const text = (await say(env, p.id, "handover", "en", { name, business: brand.name, [p.business.noun]: brand.name })) || `Thanks, ${name}. Someone from ${brand.name} will reply shortly.`;
  const detail = m.text || (m.kind === "audio" ? "A voice note: listen in the WhatsApp inbox." : file ? `${file.name} is in the WhatsApp inbox.` : "");
  await respond(env, conv, "replies", { text, title: `${who} wrote`, detail, routine: false }, async () => {});
  return "handover";
}

/** A demo without its own sample data: one person for each role, so one-click sign-in works. */
export async function defaultSeed(env: Env): Promise<void> {
  const p = productOf(env.PRODUCT);
  await seedUsers(env.DB, p.roles.map((r, i) => ({ role: r.id, name: i === 0 ? p.demo.owner : `${p.demo.short} ${r.label.toLowerCase()}`, email: `${r.id}@demo.example` })));
}
