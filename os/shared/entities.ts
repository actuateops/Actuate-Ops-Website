// Every kind of record. The shared ones (invoices, payments, tasks) are in
// shared/entities/common.ts, the clinic core's in shared/clinic/entities.ts,
// and each product's own in its folder (shared/products/<id>/entities.ts).
// Each install keeps all of them in one table; the product decides which
// kinds exist (anything else is a 404) and what they're called.
//
// A product reads definitions through entityOf(product, name): its own
// records first (so two products can each have a "customer"), then the
// shared ones, in the product's words (OB/GYN's doctors, rooms and services
// are the clinic core's dentists, chairs and treatments renamed).

import type { EntityDef, Option } from "./schema.ts";
import type { EntityWords } from "./products/kit.ts";
import { PACKS } from "./products/index.ts";
import { PACK } from "./products.ts";
import { PLATFORM_ENTITIES, PLATFORM_PROTECTED } from "./entities/common.ts";
import { CLINIC_ENTITIES, CLINIC_PROTECTED } from "./clinic/entities.ts";

export { APPOINTMENT_STATUSES } from "./clinic/entities.ts";
export { TOOTH_CONDITIONS } from "./products/dental/entities.ts";
export { CA_SERVICES, COMPLIANCE_STATUSES, DOC_KINDS } from "./products/ca/entities.ts";
export { ENQUIRY_STATUSES, EVENT_STATUSES, EVENT_TYPES, RSVP, proposalTotals } from "./products/events/entities.ts";

/**
 * Every definition by name, shared ones first. Where two products have a
 * record of the same name, the first registered keeps it here; each
 * product's own is always what entityOf() gives it.
 */
export const ENTITIES: Record<string, EntityDef> = {};
for (const e of [...PLATFORM_ENTITIES, ...CLINIC_ENTITIES, ...PACKS.flatMap((p) => p.own)]) ENTITIES[e.name] ??= e;

/** Which entities each product uses. Anything else is a 404 on that install. */
export const PRODUCT_ENTITIES: Record<string, string[]> = Object.fromEntries(PACKS.map((p) => [p.def.id, p.entities]));

/** Fields only the platform sets (numbers, totals paid, sign-offs), never a generic form. */
export const PROTECTED: Record<string, string[]> = { ...PLATFORM_PROTECTED, ...CLINIC_PROTECTED };
for (const p of PACKS) for (const [k, v] of Object.entries(p.protected ?? {})) PROTECTED[k] ??= v;

/** A definition in a product's words: its label, field labels and options, and status names. */
export function withWords(def: EntityDef, w: EntityWords): EntityDef {
  const rename = (o: Option[] | undefined) => (o && w.statuses ? o.map((x) => (w.statuses![x.value] ? { ...x, label: w.statuses![x.value]! } : x)) : o);
  const statuses = rename(def.statuses);
  return {
    ...def,
    label: w.label ?? def.label,
    plural: w.plural ?? def.plural,
    ...(statuses ? { statuses } : {}),
    fields: def.fields.map((f) => {
      const g = w.fields?.[f.key] ? { ...f, ...w.fields[f.key] } : f;
      return g.key === "status" && w.statuses && g.options ? { ...g, options: rename(g.options) } : g;
    }),
  };
}

const views = new Map<string, Record<string, EntityDef>>();

/** Every definition as one product sees it: its own records, then the shared ones, in its words. */
export function entitiesOf(product: string): Record<string, EntityDef> {
  let v = views.get(product);
  if (!v) {
    const pack = PACK[product];
    v = { ...ENTITIES };
    for (const e of pack?.own ?? []) v[e.name] = e;
    for (const [name, w] of Object.entries(pack?.words ?? {})) if (v[name]) v[name] = withWords(v[name], w);
    views.set(product, v);
  }
  return v;
}

/** One definition as a product sees it. */
export const entityOf = (product: string, name: string): EntityDef | undefined => entitiesOf(product)[name];

/** The kinds of record a product has (a product nobody registered has invoices and payments). */
export const entitiesIn = (product: string): string[] => PRODUCT_ENTITIES[product] ?? ["invoice", "payment"];

/** Fields of a record that only the platform sets, for this product. */
export function protectedOf(product: string, name: string): string[] {
  const pack = PACK[product];
  if (pack?.own.some((e) => e.name === name)) return pack.protected?.[name] ?? [];
  return PROTECTED[name] ?? [];
}

// The app runs one install, so it sets the product once it knows it, and
// entity() then reads that product's definitions. The Worker never sets
// it: it always asks entityOf() with the install's product.
let active: string | null = null;

/** The app: which product the generic lookups below answer for. */
export function setActiveProduct(product: string | null): void {
  active = product;
}

/** A definition: the active product's in the app, else the shared one. */
export const entity = (name: string): EntityDef | undefined => (active ? entityOf(active, name) : ENTITIES[name]);
