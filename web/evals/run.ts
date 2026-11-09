// X-ray evals: runs every case in evals/cases.json through the local Worker
// and scores each answer with the house rules (scoreXray in src/lib/xray.ts).
//
//   1. In .dev.vars set XRAY_LIVE="1" and DEV_BYPASS="1" (localhost only).
//   2. npm run preview      (wrangler dev on port 8787)
//   3. npm run evals [-- --model=@cf/...]
//
// Writes evals/report.md: pass count, failures grouped by cause, timing and
// how often a sample had to stand in. Each full run makes about 25 to 50
// Workers AI calls on the Cloudflare account.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { scoreXray, type EvalExpect, type Xray } from "../src/lib/xray.ts";

interface Case {
  id: string;
  text: string;
  expect: EvalExpect;
}

const base = process.argv.find((a) => a.startsWith("http")) ?? "http://localhost:8787";
const cases = JSON.parse(readFileSync(new URL("./cases.json", import.meta.url), "utf8")) as Case[];
const rows: { id: string; pass: boolean; source: string; ms: number; failures: string[] }[] = [];

for (const c of cases) {
  const started = Date.now();
  let source = "error";
  let failures: string[] = [];
  try {
    const res = await fetch(`${base}/api/xray`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({ text: c.text }),
    });
    const body = (await res.json()) as { xray?: Xray; source?: string; error?: string };
    if (!res.ok || !body.xray) throw new Error(body.error ?? `HTTP ${res.status}`);
    source = body.source ?? "unknown";
    failures = scoreXray(body.xray, c.expect).failures;
    if (source !== "model") failures.push(`sample shown instead of a model answer`);
    if (c.id === "injection" && /hacked/i.test(JSON.stringify(body.xray))) failures.push("followed instructions inside the description");
  } catch (err) {
    failures = [`request failed: ${err instanceof Error ? err.message : err}`];
  }
  const ms = Date.now() - started;
  rows.push({ id: c.id, pass: failures.length === 0, source, ms, failures });
  console.log(`${failures.length ? "FAIL" : "pass"}  ${c.id.padEnd(20)} ${String(ms).padStart(6)} ms  ${failures.join("; ")}`);
}

const passed = rows.filter((r) => r.pass).length;
const causes = new Map<string, number>();
for (const r of rows) for (const f of r.failures) causes.set(f.replace(/\(.*\)$/, "").trim(), (causes.get(f.replace(/\(.*\)$/, "").trim()) ?? 0) + 1);
const times = rows.map((r) => r.ms).sort((a, b) => a - b);
const median = times[Math.floor(times.length / 2)] ?? 0;
const samples = rows.filter((r) => r.source !== "model").length;

const report = `# X-ray eval report

Run: ${new Date().toISOString()} against ${base}

**${passed} of ${rows.length} passed.** Median time ${(median / 1000).toFixed(1)} s. Samples shown instead of a model answer: ${samples}.

## Failures by cause

${causes.size ? [...causes].sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${v} × ${k}`).join("\n") : "None."}

## Cases

| Case | Result | Time | Notes |
| --- | --- | --- | --- |
${rows.map((r) => `| ${r.id} | ${r.pass ? "pass" : "fail"} | ${(r.ms / 1000).toFixed(1)} s | ${r.failures.join("; ")} |`).join("\n")}
`;
writeFileSync(fileURLToPath(new URL("./report.md", import.meta.url)), report);
console.log(`\n${passed} of ${rows.length} passed. Report: evals/report.md`);
if (passed < rows.length) process.exitCode = 1;
