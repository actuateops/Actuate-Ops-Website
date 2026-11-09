// Post-build size budgets (run `npm run build` first, then `npm run budgets`).
// - JavaScript a visitor downloads on first load: 60 KB compressed
// - fonts: 120 KB

import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const gz = (file: string) => gzipSync(readFileSync(file)).length;
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
const problems: string[] = [];

const html = readFileSync(join(dist, "index.html"), "utf8");

// The page's module scripts plus everything they import.
const seen = new Set<string>();
const queue = [...html.matchAll(/src="\/_astro\/([^"]+\.js)"/g)].map((m) => m[1]!);
while (queue.length) {
  const name = queue.shift()!;
  if (seen.has(name)) continue;
  seen.add(name);
  const code = readFileSync(join(dist, "_astro", name), "utf8");
  for (const m of code.matchAll(/(?:import|from)\s*\(?\s*["']\.\/([^"']+\.js)["']/g)) queue.push(m[1]!);
}
const js = [...seen].reduce((sum, n) => sum + gz(join(dist, "_astro", n)), 0);
console.log(`JavaScript: ${kb(js)} (${[...seen].join(", ")})`);
if (js > 60 * 1024) problems.push(`JavaScript is ${kb(js)}, over 60 KB`);

const fonts = ["archivo-wdth.woff2", "geist-mono.woff2"].reduce((s, f) => s + statSync(join(dist, "fonts", f)).size, 0);
console.log(`fonts: ${kb(fonts)}`);
if (fonts > 120 * 1024) problems.push(`fonts are ${kb(fonts)}, over 120 KB`);

if (problems.length) {
  console.log(`\n${problems.join("\n")}`);
  process.exitCode = 1;
} else console.log("\nAll budgets met.");
