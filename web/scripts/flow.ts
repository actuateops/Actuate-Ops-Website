// End-to-end check of the visitor's path, in headless Chrome against
// `npm run preview` (wrangler dev on port 8787, local D1):
//   sort the inbox → approve a message → payoff panel → pause the hero →
//   an old /#talk link lands on /talk → the X-ray note on /examples →
//   "Talk to us" from the header with only the required fields →
//   confirmation, then the row is read back from local D1, with the time
//   its email alert went to the (simulated) send_email binding.
//
//   node scripts/flow.ts [baseUrl]
//
// The Turnstile widget uses Cloudflare's always-pass test key, so it loads
// from challenges.cloudflare.com.

import { execFileSync, spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = process.argv[2] ?? "http://localhost:8787";
const PORT = 9335;
const profile = join(tmpdir(), `actuateops-flow-${process.pid}`);
const chrome = spawn(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ["--headless=new", "--hide-scrollbars", "--no-first-run", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "about:blank"],
  { stdio: "ignore" },
);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const steps: string[] = [];
const problems: string[] = [];
const check = (ok: boolean, what: string) => (ok ? steps.push(`ok   ${what}`) : problems.push(what));

// Repeated runs would hit the real hourly limits (3 applications an hour), so
// start from clean local counters. Local D1 only.
execFileSync("npx", ["wrangler", "d1", "execute", "DB", "--local", "--command", "DELETE FROM rate_limits"], { stdio: "ignore" });

try {
  let wsUrl = "";
  for (let i = 0; i < 50 && !wsUrl; i++) {
    try {
      const list = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
      wsUrl = list.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? "";
    } catch {
      /* not up yet */
    }
    if (!wsUrl) await sleep(200);
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const pending = new Map<number, (m: { result?: { result?: { value?: unknown }; exceptionDetails?: unknown } }) => void>();
  const errors: string[] = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(String(e.data));
    if (m.id) pending.get(m.id)?.(m);
    if (m.method === "Runtime.exceptionThrown") errors.push(JSON.stringify(m.params.exceptionDetails).slice(0, 300));
  });
  const send = (method: string, params: object = {}) =>
    new Promise<{ result?: { result?: { value?: unknown }; exceptionDetails?: unknown } }>((r) => {
      pending.set(++id, r);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const run = async <T>(expression: string): Promise<T> => {
    const m = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (m.result?.exceptionDetails) throw new Error(`page script failed: ${JSON.stringify(m.result.exceptionDetails).slice(0, 400)}`);
    return m.result?.result?.value as T;
  };
  const waitFor = async (expression: string, ms = 20_000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await run<boolean>(expression)) return true;
      await sleep(250);
    }
    return false;
  };

  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `${base}/` });
  await sleep(2500);

  // 1. Inbox: put the first message in the right lane, the second in a wrong one.
  const first = await run<{ placed: string; verdict: string; score: string }>(`(async () => {
    const card = () => document.querySelector("[data-inbox-queue] .mail");
    card().querySelector('[data-pick="software"]').click();
    await new Promise(r => setTimeout(r, 700));
    card().querySelector('[data-pick="you"]').click();
    await new Promise(r => setTimeout(r, 700));
    const inv = document.querySelector('[data-lane="software"] [data-mail="invoice"]');
    const quote = document.querySelector('[data-lane="you"] [data-mail="quote"]');
    return { placed: !!inv && !!quote ? "both" : "missing", verdict: quote?.querySelector(".mail-verdict").textContent, score: document.querySelector("[data-inbox-score]").textContent };
  })()`);
  check(first.placed === "both", `inbox: messages move to the chosen lanes (${first.placed})`);
  check(/AI/.test(first.verdict), `inbox: a wrong lane says where we'd put it ("${first.verdict}")`);
  check(/1 of 2 sorted the way we would/.test(first.score), `inbox: score reads "${first.score}"`);

  const sorted = await run<{ remaining: number; approved: boolean; score: string }>(`(async () => {
    document.querySelector("[data-inbox-sort]").click();
    await new Promise(r => setTimeout(r, 700));
    const btn = document.querySelector('[data-mail="discount"] [data-approve]');
    btn.click();
    await new Promise(r => setTimeout(r, 300));
    return { remaining: document.querySelectorAll("[data-inbox-queue] .mail").length, approved: btn.disabled && btn.textContent === "Approved", score: document.querySelector("[data-inbox-score]").textContent };
  })()`);
  check(sorted.remaining === 0, "inbox: “Sort the rest our way” empties the queue");
  check(sorted.approved && /1 approved by you/.test(sorted.score), `inbox: approving counts ("${sorted.score}")`);

  // 2. Inbox payoff panel appears once everything is sorted.
  const payoff = await run<string>(`(() => { const p = document.querySelector("[data-inbox-done]"); return p.hidden ? "hidden" : p.textContent.replace(/\\s+/g, " ").trim(); })()`);
  check(/3 for plain software, 3 for AI, 2 for you/.test(payoff), `inbox: payoff panel ("${payoff.slice(0, 80)}…")`);

  // 3. Hero motion can be paused.
  const paused = await run<string>(`(() => { const b = document.querySelector("[data-motion-toggle]"); b.click(); const r = b.getAttribute("aria-pressed") + " " + document.querySelector("[data-hero]").classList.contains("motion-paused"); b.click(); return r; })()`);
  check(paused === "true true", `hero: motion pauses ("${paused}")`);

  // 4. Old links to the one-page site open the page their section moved to.
  await send("Page.navigate", { url: `${base}/?task=Quotes#talk` });
  const moved = await waitFor(`location.pathname === "/talk" && document.querySelector('textarea[name="task"]').value === "Quotes"`, 8000);
  check(moved, "moved: /?task=…#talk opens /talk with the task filled in");

  // 5. X-ray is "coming soon": a note on the Examples page, no form.
  await send("Page.navigate", { url: `${base}/examples` });
  await sleep(1500);
  const soon = await run<{ form: boolean; kicker: string }>(`({
    form: !!document.querySelector("[data-xray-form]"),
    kicker: document.querySelector("#xray .section-eyebrow").textContent.trim(),
  })`);
  check(!soon.form && /Coming soon/.test(soon.kicker), `x-ray: coming soon on /examples ("${soon.kicker}")`);

  // 6. Talk to us, from the header: only four fields are required.
  await run(`document.querySelector(".cmast-cta").click()`);
  await waitFor(`location.pathname === "/talk" && !!document.querySelector("[data-apply-form]")`, 8000);
  await sleep(800);
  await run(`(() => {
    const f = document.querySelector("[data-apply-form]");
    const set = (n, v) => { const el = f.elements.namedItem(n); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
    set("name", "Flow Test");
    set("email", "flow.test@example.com");
    set("business", "Flow Test Traders");
    set("task", "We answer quote requests by hand from a Google Sheet.");
    f.querySelector('input[name="consent"]').click();
  })()`);

  // An empty required field is caught before sending.
  const caught = await run<string>(`(() => {
    const f = document.querySelector("[data-apply-form]");
    const name = f.elements.namedItem("name");
    name.value = "";
    f.requestSubmit();
    const msg = document.querySelector("[data-apply-error]").textContent;
    name.value = "Flow Test";
    return msg + " | focus=" + document.activeElement?.id;
  })()`);
  check(/name/.test(caught) && /ap-name/.test(caught), `apply: missing name is caught ("${caught}")`);

  await run(`document.querySelector("[data-apply-form]").requestSubmit()`);
  const done = await waitFor(`!document.querySelector("[data-apply-done]").hidden`);
  const errText = await run<string>(`document.querySelector("[data-apply-error]").textContent`);
  check(done, `apply: the confirmation shows${done ? "" : ` (error: "${errText}")`}`);

  check(errors.length === 0, `no uncaught exceptions${errors.length ? `: ${errors.join(" | ")}` : ""}`);
  ws.close();
} catch (err) {
  problems.push(String(err));
} finally {
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}

// 4. The application landed in local D1, with the X-ray, and is then removed.
try {
  const out = execFileSync(
    "npx",
    ["wrangler", "d1", "execute", "DB", "--local", "--json", "--command", "SELECT business, task, team_size, phone, notified_at FROM applications WHERE email = 'flow.test@example.com'"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
  const rows = (JSON.parse(out) as { results: { business: string; task: string; notified_at: string | null }[] }[])[0]?.results ?? [];
  const row = rows.at(-1);
  check(rows.length >= 1 && row!.business === "Flow Test Traders", `d1: message stored (${JSON.stringify(row)})`);
  // Locally the alert isn't sent: wrangler dev prints it and saves the text to a file.
  check(Boolean(row?.notified_at), `email: alert handed to the send_email binding (notified_at ${row?.notified_at ?? "empty: is NOTIFY_TO in .dev.vars?"})`);
  execFileSync("npx", ["wrangler", "d1", "execute", "DB", "--local", "--command", "DELETE FROM applications WHERE email = 'flow.test@example.com'"], { stdio: "ignore" });
} catch (err) {
  problems.push(`d1 check failed: ${err}`);
}

console.log(steps.join("\n"));
if (problems.length) {
  console.log(`\n${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
  process.exitCode = 1;
} else console.log("\nThe whole path works.");
