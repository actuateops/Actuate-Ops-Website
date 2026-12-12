// The products. Each is a set of modules, roles and menus on the same
// platform, defined in its own folder (shared/products/<id>/) and listed in
// shared/products/index.ts. A client's install runs one product; its owner
// can switch optional modules off in Settings.

import { PACKS } from "./products/index.ts";
import { COMMON, COMMON_NAV, OWNER_ROLE, type Access, type ProductDef, type ProductId, type ProductPack } from "./products/kit.ts";

export type { Access, EntityWords, ModuleDef, NavItem, ProductDef, ProductId, ProductPack, RoleDef, Template } from "./products/kit.ts";

export const PRODUCTS: Record<ProductId, ProductDef> = Object.fromEntries(PACKS.map((p) => [p.def.id, p.def]));

/** Each product's pack (definition, records, messages, workflows), by id. */
export const PACK: Record<ProductId, ProductPack> = Object.fromEntries(PACKS.map((p) => [p.def.id, p]));

const unknown = new Map<string, ProductPack>();

/**
 * What an install runs when PRODUCT names no registered product (a typo, or
 * one still being built): the shared back office only, with invoices and
 * payments. Never another product's pages, messages or jobs.
 */
export function unknownPack(id: string): ProductPack {
  const key = id || "none";
  let p = unknown.get(key);
  if (!p) {
    p = {
      def: {
        id: key,
        name: "Actuate Ops",
        tagline: "Business management",
        customer: { entity: "", one: "customer", many: "customers" },
        business: { noun: "business", full: "business" },
        modules: [COMMON.dashboard, COMMON.billing, COMMON.messages, COMMON.queue, COMMON.team, COMMON.settings],
        roles: [OWNER_ROLE],
        nav: [COMMON_NAV.today, COMMON_NAV.messages, COMMON_NAV.queue, COMMON_NAV.billing, COMMON_NAV.settings],
        demo: { name: "Demo business", short: "Demo", colour: "#334155", city: "", owner: "Demo owner" },
      },
      own: [],
      entities: ["invoice", "payment"],
      templates: [],
      workflows: [],
      leads: [],
    };
    unknown.set(key, p);
  }
  return p;
}

/** A product's pack, or the safe one for an id nobody registered. */
export const packOf = (id: string | undefined): ProductPack => PACK[id ?? ""] ?? unknownPack(id ?? "");

export const productOf = (id: string | undefined): ProductDef => packOf(id).def;

/** Whether a product runs on a shared core ("clinic"). */
export const hasCapability = (product: ProductDef, capability: string) => product.capabilities?.includes(capability) === true;

/** What a role may do in a module, given which modules are switched on. */
export function accessTo(product: ProductDef, roleId: string, module: string, enabled: string[] | null): Access | null {
  const mod = product.modules.find((m) => m.id === module);
  if (!mod) return null;
  if (enabled && !mod.core && !enabled.includes(module)) return null;
  const role = product.roles.find((r) => r.id === roleId);
  if (!role) return null;
  if (role.access === "all") return "edit";
  if (module === "settings" || module === "team") return role.admin ? "edit" : null;
  return role.access[module] ?? null;
}

export const isAdmin = (product: ProductDef, roleId: string) => product.roles.find((r) => r.id === roleId)?.admin === true;

/** The admin role's name in lower case, as sentences use it: "owner", "partner". */
export const adminWord = (product: ProductDef) => product.roles.find((r) => r.admin)?.label.toLowerCase() ?? "owner";
