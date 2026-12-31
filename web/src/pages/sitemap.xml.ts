import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { INDUSTRIES } from "../data/industries.ts";
import { CHAPTERS } from "../data/chapters.ts";
import { PRODUCTS } from "../data/products.ts";
import { GROUPS } from "../data/town/services.ts";

// Only pages meant for search: the home page, the chapters, the industry
// pages, the product pages, privacy, and real case studies. Illustrative examples stay out (they're also marked
// noindex).
export const GET: APIRoute = async ({ site }) => {
  const real = (await getCollection("examples")).filter((e) => e.data.kind === "real");
  const paths = [
    "/",
    "/services",
    ...GROUPS.map((g) => `/services/${g.id}`),
    "/ai-os",
    ...CHAPTERS.map((c) => c.path),
    ...INDUSTRIES.map((i) => `/for/${i.slug}`),
    ...PRODUCTS.map((p) => `/products/${p.slug}`),
    "/privacy",
    "/work/ledger-locker",
    ...real.map((e) => `/work/${e.id}`),
  ];
  const urls = paths.map((p) => `  <url><loc>${new URL(p, site).href}</loc></url>`).join("\n");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { "content-type": "application/xml; charset=utf-8" },
  });
};
