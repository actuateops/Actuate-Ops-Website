// The client's public website, started by src/main.tsx: at /site/... (any
// address), at / on the site's own address, and someone's own page at
// /p/me/<token>. Its styles load with it (scoped under .site), and nothing
// of the back office does.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, RouterProvider } from "react-router";
import type { SiteResponse } from "../../shared/site.ts";
import { api } from "../lib/api.ts";
import { SITE_KEY } from "./api.ts";
import { MeRoute, SiteRoute } from "./App.tsx";
import type { SiteBase } from "./where.ts";
import "./site.css";

export function startSite(root: HTMLElement, o: { base: SiteBase | "auto"; site: Promise<unknown> }): void {
  const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } });
  // The content was asked for while this code loaded: the first screen waits for that request
  // rather than making another (asked again only if it failed, for the reason).
  void queryClient.prefetchQuery({
    queryKey: SITE_KEY,
    queryFn: async () => {
      const s = await o.site;
      return s && typeof s === "object" && "site" in s ? (s as SiteResponse) : api<SiteResponse>("/public/site");
    },
  });
  const base: SiteBase = o.base === "auto" ? "/site" : o.base;
  const router = createBrowserRouter([
    { path: "/p/me/:token", element: <MeRoute /> },
    { path: "/site/*", element: <SiteRoute base="/site" /> },
    // On the site's own address the website is the whole address.
    ...(base === "" ? [{ path: "/*", element: <SiteRoute base="" /> }] : [{ path: "*", element: <SiteRoute base="/site" /> }]),
  ]);
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
}
