// Every product's website entry and its extra Website settings editor,
// each loaded only when it's needed: a visitor downloads the shell and
// their install's own product, never the others, and the back office loads
// only an editor, only on Settings → Website. Each entry is in its
// product's pages folder: src/pages/<id>/site/index.tsx (the website) and
// src/pages/<id>/site/editor.tsx (the editor, back office code only). Its
// id must match the product's pack in shared/products/.

import type { ComponentType } from "react";
import type { SiteEditorProps, SiteProduct } from "./registry.ts";

export interface SiteEntry {
  site: () => Promise<SiteProduct>;
  /** The product's own fields in Settings → Website, saved with the rest. */
  editor: () => Promise<ComponentType<SiteEditorProps> | null>;
}

export const SITES: Record<string, SiteEntry> = {
  dental: {
    site: () => import("../pages/dental/site/index.tsx").then((m) => m.dentalSite),
    editor: () => import("../pages/dental/site/editor.tsx").then((m) => m.DentalSiteEditor),
  },
  ca: {
    site: () => import("../pages/ca/site/index.tsx").then((m) => m.caSite),
    editor: () => import("../pages/ca/site/editor.tsx").then((m) => m.CaSiteEditor),
  },
  events: {
    site: () => import("../pages/events/site/index.tsx").then((m) => m.eventsSite),
    editor: () => import("../pages/events/site/editor.tsx").then((m) => m.EventsSiteEditor),
  },
  obgyn: {
    site: () => import("../pages/obgyn/site/index.tsx").then((m) => m.obgynSite),
    editor: () => import("../pages/obgyn/site/editor.tsx").then((m) => m.ObgynSiteEditor),
  },
  dance: {
    site: () => import("../pages/dance/site/index.tsx").then((m) => m.danceSite),
    editor: () => import("../pages/dance/site/editor.tsx").then((m) => m.DanceSiteEditor),
  },
  jewellery: {
    site: () => import("../pages/jewellery/site/index.tsx").then((m) => m.jewellerySite),
    editor: () => import("../pages/jewellery/site/editor.tsx").then((m) => m.JewellerySiteEditor),
  },
};

/** The install's entry, or null for a product without one (it gets the generic site). */
export const loadSite = (id: string): Promise<SiteProduct | null> => SITES[id]?.site() ?? Promise.resolve(null);

/** The product's editor for Settings → Website, or null. */
export const loadEditor = (id: string): Promise<ComponentType<SiteEditorProps> | null> => SITES[id]?.editor() ?? Promise.resolve(null);
