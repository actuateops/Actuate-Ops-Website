// What every screen, widget and card can read: the site (useSiteData) and,
// on a customer's own page, their page (useMeData). The shell provides
// both; products read them instead of fetching again.

import { createContext, useContext, type ReactNode } from "react";
import type { MeData, SiteData } from "./registry.ts";

const SiteCtx = createContext<SiteData | null>(null);
const MeCtx = createContext<MeData | null>(null);

export const SiteDataProvider = ({ value, children }: { value: SiteData; children: ReactNode }) => <SiteCtx.Provider value={value}>{children}</SiteCtx.Provider>;
export const MeDataProvider = ({ value, children }: { value: MeData | null; children: ReactNode }) => <MeCtx.Provider value={value}>{children}</MeCtx.Provider>;

/** The site: content, brand, contact, the live block, links to screens, the theme and the layout. */
export function useSiteData(): SiteData {
  const v = useContext(SiteCtx);
  if (!v) throw new Error("useSiteData outside the website's shell");
  return v;
}

/** Null outside the shell (a card shown somewhere else). */
export const useSiteDataMaybe = (): SiteData | null => useContext(SiteCtx);

/** Someone's own page, on /p/me/<token>; null elsewhere. */
export const useMeData = (): MeData | null => useContext(MeCtx);
