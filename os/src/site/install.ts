// A product's entry as the shell uses it: its own parts first, then its
// cores', then the shared ones, with the generic defaults for anything it
// leaves out. A product without an entry gets the generic site.

import type { SiteResponse } from "../../shared/site.ts";
import { SHARED_ACTIONS, SHARED_CARDS } from "./cards/shared.tsx";
import type { ActionHandlers, CardRenderers, SiteInstalled, SiteProduct } from "./registry.ts";
import { GENERIC_NAV, GENERIC_SCREENS, GENERIC_TABS } from "./screens.tsx";

/** "No. 14, 9th Main, 4th Block, Jayanagar, Bengaluru 560011" → "Jayanagar, Bengaluru". */
export function placeOf(site: SiteResponse): string {
  const parts = site.contact.address
    .split(",")
    .map((p) => p.replace(/\b\d{6}\b/, "").trim())
    .filter(Boolean);
  if (parts.length >= 2) return parts.slice(-2).join(", ");
  return parts[0] || site.business.city || "";
}

const cache = new WeakMap<SiteProduct, SiteInstalled>();
let generic: SiteInstalled | null = null;

export function installSite(p: SiteProduct | null, id: string): SiteInstalled {
  if (p && cache.has(p)) return cache.get(p)!;
  if (!p && generic && generic.id === id) return generic;
  const cores = p?.cores ?? [];
  const nav = p?.nav ?? GENERIC_NAV;
  const out: SiteInstalled = {
    id: p?.id ?? id,
    nav,
    tabs: (p?.tabs ?? (p?.nav ? [nav[0]!.id, "ask", ...nav.filter((n) => n.id !== nav[0]!.id && !n.ask).slice(-2).map((n) => n.id)] : GENERIC_TABS)).slice(0, 4),
    screens: p?.screens ?? GENERIC_SCREENS,
    place: p?.place ?? placeOf,
    hours: p?.hours ?? (() => null),
    assistant: p?.assistant ?? (() => ({})),
    cards: Object.assign({}, SHARED_CARDS, ...cores.map((c) => c.cards ?? {}), p?.cards ?? {}) as CardRenderers,
    actions: Object.assign({}, SHARED_ACTIONS, ...cores.map((c) => c.actions ?? {}), p?.actions ?? {}) as ActionHandlers,
    me: p?.me ?? {},
    art: p?.art?.length ? p.art : ["desk"],
    callback: p?.callback ?? null,
  };
  if (p) cache.set(p, out);
  else generic = out;
  return out;
}
