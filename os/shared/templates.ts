// Message templates: every message the platform sends, per language, with
// {placeholders}. Each product's are in its folder
// (shared/products/<id>/templates.ts). The client edits the wording in
// Settings. On real WhatsApp, messages that start a conversation
// (reminders, recalls, invitations) must also be approved by Meta as
// templates under the same names.

import type { Lang } from "./understand.ts";
import type { Template } from "./products/kit.ts";
import { PACKS } from "./products/index.ts";

export type { Template } from "./products/kit.ts";

export const TEMPLATES: Record<string, Template[]> = Object.fromEntries(PACKS.map((p) => [p.def.id, p.templates]));

/** A product's templates (none for a product nobody registered). */
export const templatesOf = (product: string): Template[] => TEMPLATES[product] ?? [];

/** Fills {placeholders}; missing ones become empty. Falls back to English. */
export function fill(text: string, vars: Record<string, string | number | null | undefined>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (vars[k] === null || vars[k] === undefined ? "" : String(vars[k]))).replace(/\s{2,}/g, " ").trim();
}

export function render(product: string, key: string, lang: string, vars: Record<string, string | number | null | undefined>, overrides?: Record<string, Partial<Record<string, string>>>): string {
  const t = templatesOf(product).find((x) => x.key === key);
  if (!t) return "";
  const custom = overrides?.[key];
  const text = custom?.[lang] || t.text[lang as Lang] || custom?.en || t.text.en;
  return fill(text, vars);
}

const DAY: Record<string, string[]> = {
  hi: ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"],
  kn: ["ಭಾನುವಾರ", "ಸೋಮವಾರ", "ಮಂಗಳವಾರ", "ಬುಧವಾರ", "ಗುರುವಾರ", "ಶುಕ್ರವಾರ", "ಶನಿವಾರ"],
};

/** A day name in the reply's language, with the date: "Thursday 3 Dec" or "गुरुवार 3 Dec". */
export function dayIn(lang: string, date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const names = DAY[lang] ?? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}
