// Runs at build time for every page. Only the prototype pages (/c/…, /d/…)
// are touched: their links to the one-page site are pointed at the
// prototype's own pages (lib/proto.ts).
import { defineMiddleware } from "astro:middleware";
import { rewriteHref } from "./lib/proto.ts";

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  const shell = context.url.pathname.match(/^\/(c|d)(\/|$)/)?.[1];
  if (!shell || !response.headers.get("content-type")?.includes("text/html")) return response;
  const html = await response.text();
  const prefix = `/${shell}`;
  const out = html.replace(/href="(\/[^"]*)"/g, (_, href: string) => `href="${rewriteHref(href, prefix)}"`);
  return new Response(out, { status: response.status, headers: response.headers });
});
