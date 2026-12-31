// Post-build checks on every page in dist/ (run after `npm run build`):
// - exactly one <h1>, and headings never skip a level
// - every internal link and #anchor points at something that exists
// - house style: no em dashes or exclamation marks in visible text
// - illustrative examples carry the Example badge and a noindex tag, and are
//   left out of the sitemap
// - every page has a title, a description and a Content-Security-Policy

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const problems: string[] = [];

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") ? [p] : [];
  });

const pages = walk(dist);
const routeOf = (file: string) => {
  const r = "/" + relative(dist, file).replace(/index\.html$/, "").replace(/\.html$/, "").replace(/\/$/, "");
  return r === "/" ? "/" : r.replace(/\/$/, "");
};
// Pages being built next that other pages may already link to. While one of
// them doesn't exist yet, links to it are listed as a warning, not a failure;
// once it's built, its links and anchors are checked like any other. Empty
// since the redesign was completed (Dec 2026).
const PLANNED = new Set<string>([]);
const pending = new Set<string>();
const html = new Map(pages.map((f) => [routeOf(f), readFileSync(f, "utf8")]));
const ids = new Map([...html].map(([route, h]) => [route, new Set([...h.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!))]));

const visibleText = (h: string) =>
  h
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<template[\s\S]*?<\/template>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ");

for (const [route, h] of html) {
  const where = route;
  const h1s = (h.match(/<h1[\s>]/g) ?? []).length;
  if (h1s !== 1) problems.push(`${where}: ${h1s} <h1> elements`);

  let last = 1;
  for (const m of h.matchAll(/<h([1-6])[\s>]/g)) {
    const level = Number(m[1]);
    if (level > last + 1) problems.push(`${where}: heading jumps from h${last} to h${level}`);
    last = level;
  }

  if (!/<title>[^<]+<\/title>/.test(h)) problems.push(`${where}: no <title>`);
  if (!/<meta name="description" content="[^"]+"/.test(h)) problems.push(`${where}: no description`);
  if (!/http-equiv="content-security-policy"/i.test(h)) problems.push(`${where}: no Content-Security-Policy`);

  const text = visibleText(h);
  if (/—/.test(text)) problems.push(`${where}: contains an em dash`);
  const bang = text.match(/[A-Za-z)][!](\s|$)/);
  if (bang) problems.push(`${where}: contains an exclamation mark ("${bang[0].trim()}")`);

  for (const m of h.matchAll(/href="(\/[^"]*)"/g)) {
    const href = m[1]!;
    if (href.startsWith("/fonts/") || href.startsWith("/_astro/")) continue;
    // Static files (icons, images, sitemap) may carry a ?v= cache-buster: check the file is built.
    const file = href.split(/[?#]/)[0]!;
    if (/\.(svg|png|ico|xml|txt|vcf)$/.test(file)) {
      if (!existsSync(join(dist, file))) problems.push(`${where}: link to missing file ${href}`);
      continue;
    }
    const [path, hash] = href.split("#") as [string, string | undefined];
    const target = path === "" ? route : path.replace(/\/$/, "") || "/";
    if (!html.has(target) && PLANNED.has(target)) {
      pending.add(target);
      continue;
    }
    if (!html.has(target)) {
      problems.push(`${where}: link to missing page ${href}`);
      continue;
    }
    if (hash && !ids.get(target)!.has(hash)) problems.push(`${where}: link to missing anchor ${href}`);
  }
}

// Examples: badge, notice and noindex; never in the sitemap.
const sitemap = readFileSync(join(dist, "sitemap.xml"), "utf8");
const exampleRoutes = [...html.keys()].filter((r) => r.startsWith("/work/"));
if (exampleRoutes.length === 0) problems.push("no example pages were built");
for (const r of exampleRoutes) {
  const h = html.get(r)!;
  const isExample = h.includes('class="case-notice"');
  if (!isExample) continue;
  if (!/<meta name="robots" content="noindex/.test(h)) problems.push(`${r}: example without noindex`);
  if (!/class="sample-tag">Example</.test(h)) problems.push(`${r}: example without the Example badge`);
  if (sitemap.includes(r)) problems.push(`${r}: example listed in the sitemap`);
}
if (!sitemap.includes("https://actuateops.com/</loc>")) problems.push("sitemap is missing the home page");

if (pending.size) console.log(`Not built yet (planned, links allowed): ${[...pending].join(", ")}`);
console.log(`Checked ${html.size} pages: ${[...html.keys()].join(", ")}`);
if (problems.length) {
  console.log(`\n${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
  process.exitCode = 1;
} else console.log("All page checks passed.");
