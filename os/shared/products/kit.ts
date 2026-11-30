// What a product is made of, as the Worker and the app both see it. Each
// product has a folder in shared/products/<id>/ with a pack: its
// definition (modules, roles, menu, demo brand and words), its kinds of
// record, its WhatsApp messages, its AI workflows and its website's lead
// kinds. shared/products/index.ts lists the packs; nothing else in shared
// code names a product.
//
// This file imports no pack (packs import it), so it can't start a cycle.

import type { AiWorkflow } from "../api.ts";
import type { EntityDef, FieldDef } from "../schema.ts";
import type { Lang } from "../understand.ts";
import type { LeadKind } from "../site.ts";
import type { ClinicWords } from "../clinic/words.ts";

/** A product's id, as PRODUCT names it in an install's wrangler.jsonc ("dental", "ca", "events"...). */
export type ProductId = string;
export type Access = "edit" | "view";

export interface ModuleDef {
  id: string;
  label: string;
  /** What it does, shown in Settings next to its switch. */
  about: string;
  /** Core modules can't be switched off. */
  core?: boolean;
}

export interface RoleDef {
  id: string;
  label: string;
  about: string;
  /** Admins also manage settings, branding and the team. */
  admin?: boolean;
  access: Record<string, Access> | "all";
}

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  module: string;
}

export interface ProductDef {
  id: ProductId;
  name: string;
  tagline: string;
  /** The people the business serves, as the app calls them. */
  customer: { entity: string; one: string; many: string };
  /**
   * What the business is: "clinic", "firm", "company", "studio" (the demo
   * strip says "a made-up clinic"), and in full for the sign-in page ("a
   * made-up CA firm"). `noun` is also the placeholder for the business's
   * name in its messages: {clinic}, {firm}, {studio}.
   */
  business: { noun: string; full: string };
  /** Shared cores the product runs on. "clinic": patients, the calendar, booking, prescriptions, reminders and recalls. */
  capabilities?: string[];
  /** Clinic products: the clinic core's words (dentist or doctor, chair or room, treatment or service). Without them, Dental's. */
  clinic?: ClinicWords;
  modules: ModuleDef[];
  roles: RoleDef[];
  nav: NavItem[];
  demo: { name: string; short: string; colour: string; city: string; owner: string };
}

/** A shared kind of record in a product's own words. */
export interface EntityWords {
  label?: string;
  plural?: string;
  /** By field key: a different label, hint, placeholder or list of options. */
  fields?: Record<string, Partial<Pick<FieldDef, "label" | "hint" | "placeholder" | "options">>>;
  /** Status names by value: { in_chair: "With the doctor" }. */
  statuses?: Record<string, string>;
}

export interface Template {
  key: string;
  label: string;
  /** Starts a conversation, so it needs a Meta-approved template on WhatsApp. */
  starts?: boolean;
  text: Partial<Record<Lang, string>> & { en: string };
}

/** One message template: key, label, text per language, and whether it starts a chat. */
export const T = (key: string, label: string, text: Template["text"], starts = false): Template => ({ key, label, text, starts });

export interface ProductPack {
  def: ProductDef;
  /** The product's own kinds of record. Shared ones (invoices, payments, tasks, the clinic core's) are only named in `entities`. */
  own: EntityDef[];
  /** Every kind of record the product uses. Anything else is a 404 on its installs. */
  entities: string[];
  /** Shared kinds of record in the product's words (applied whenever the product reads a definition). */
  words?: Record<string, EntityWords>;
  /** Fields of its own records that only the platform sets (numbers, totals paid, sign-offs), never a generic form. */
  protected?: Record<string, string[]>;
  /** Every message it sends. Shared code sends "handover", "bill" and "me_link" when they're here. */
  templates: Template[];
  /** The workflows Settings → AI and WhatsApp sets a mode for. */
  workflows: AiWorkflow[];
  /** What the website's lead form can ask a person for. */
  leads: LeadKind[];
}

/** Modules every product has. */
export const COMMON = {
  messages: { id: "messages", label: "WhatsApp", about: "One inbox for WhatsApp, with AI drafting replies for your team to approve." },
  queue: { id: "queue", label: "Needs a person", about: "Everything waiting for a person: drafts to approve, urgent messages, checks that failed.", core: true },
  billing: { id: "billing", label: "Billing", about: "Invoices, receipts and UPI payment links in your name." },
  reports: { id: "reports", label: "Reports", about: "Collections, workload and trends." },
  team: { id: "team", label: "Team", about: "Who can sign in and what each role can do.", core: true },
  settings: { id: "settings", label: "Settings", about: "Brand, business details, modules and messages.", core: true },
  dashboard: { id: "dashboard", label: "Today", about: "The day at a glance.", core: true },
} satisfies Record<string, ModuleDef>;

/** Menu entries every product has. */
export const COMMON_NAV = {
  today: { to: "/", label: "Today", icon: "home", module: "dashboard" },
  messages: { to: "/messages", label: "WhatsApp", icon: "chat", module: "messages" },
  queue: { to: "/queue", label: "Needs a person", icon: "inbox", module: "queue" },
  billing: { to: "/billing", label: "Billing", icon: "receipt", module: "billing" },
  settings: { to: "/settings", label: "Settings", icon: "settings", module: "settings" },
} satisfies Record<string, NavItem>;

/** The owner of a stub or a product that isn't registered: everything, as the only role. */
export const OWNER_ROLE: RoleDef = { id: "owner", label: "Owner", about: "Everything, including settings, brand and team.", admin: true, access: "all" };
