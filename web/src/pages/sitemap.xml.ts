import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { GROUPS } from "../data/town/services.ts";
import { SERVICE_PAGES } from "../data/town/service-pages.ts";

// Only pages meant for search. Sample projects stay out (they're also marked
// noindex); real case studies in the collection are listed.
export const GET: APIRoute = async ({ site }) => {
  const real = (await getCollection("examples")).filter((e) => e.data.kind === "real");
  const paths = [
    "/",
    "/services",
    ...GROUPS.map((g) => `/services/${g.id}`),
    ...SERVICE_PAGES.map((p) => `/services/${p.id}`),
    "/ai-os",
    "/how",
    "/work",
    "/work/ledger-locker",
    ...real.map((e) => `/work/${e.id}`),
    "/about",
    "/talk",
    "/privacy",
  ];
  const urls = paths.map((p) => `  <url><loc>${new URL(p, site).href}</loc></url>`).join("\n");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { "content-type": "application/xml; charset=utf-8" },
  });
};
