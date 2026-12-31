// End-to-end check of the visitor's path, in headless Chrome against
// `npm run preview` (wrangler dev on port 8787, local D1):
//   the town's buildings and Pause motion → an old /#talk link lands on
//   /talk → Try your AI OS carries its choices into the form →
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

  // 1. The town: every building is a link, and motion can be paused.
  const town = await run<{ buildings: number; paused: string }>(`(() => {
    const box = document.querySelector("[data-motion-toggle]");
    box.click();
    const paused = document.documentElement.dataset.motion ?? "";
    box.click();
    return { buildings: document.querySelectorAll("[data-hero] a.bld").length, paused };
  })()`);
  check(town.buildings >= 9, `town: ${town.buildings} buildings are links`);
  check(town.paused === "paused", `town: Pause motion pauses ("${town.paused}")`);

  // 2. Old links to the one-page site open the page their section moved to.
  await send("Page.navigate", { url: `${base}/?task=Quotes#talk` });
  const moved = await waitFor(`location.pathname.replace(/\\/$/, "") === "/talk" && document.querySelector('textarea[name="task"]').value === "Quotes"`, 8000);
  check(moved, "moved: /?task=…#talk opens /talk with the task filled in");

  // 3. Try your AI OS: "Send me a version for my business" carries the choices into the form.
  await send("Page.navigate", { url: `${base}/ai-os#try` });
  await sleep(1500);
  await run(`document.querySelector("[data-send-version]").click()`);
  const carried = await waitFor(`location.pathname.replace(/\\/$/, "") === "/talk" && /Modules:/.test(document.querySelector('textarea[name="task"]').value)`, 8000);
  check(carried, "try: the sample's business type and modules arrive in the task field");

  // 4. From another page, the header's Talk to us opens the form.
  await send("Page.navigate", { url: `${base}/work` });
  await sleep(1200);

  // 5. Talk to us, from the header: only four fields are required.
  await run(`document.querySelector(".top-cta").click()`);
  await waitFor(`location.pathname.replace(/\\/$/, "") === "/talk" && !!document.querySelector("[data-apply-form]")`, 8000);
  await sleep(800);
  await run(`(() => {
    const f = document.querySelector("[data-apply-form]");
    const set = (n, v) => { const el = f.elements.namedItem(n); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
    set("name", "Flow Test");
    set("email", "flow.test@example.com");
    set("business", "Flow Test Traders");
    set("task", "We need a new website and want more enquiries from Google.");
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

// 6. The message landed in local D1, and is then removed.
try {
  const out = execFileSync(
    "npx",
    ["wrangler", "d1", "execute", "DB", "--local", "--json", "--command", "SELECT business, task, team_size, phone, notified_at FROM applications WHERE email = 'flow.test@example.com'"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
  const rows = (JSON.parse(out) as { results: { business: string; task: string; notified_at: string | null }[] }[])[0]?.results ?? [];
  const row = rows.at(-1);
  check(rows.length >= 1 && row!.business === "Flow Test Traders", `d1: message stored (${JSON.stringify(row)})`);
  // Alerts go through Resend (worker/notify.ts); without RESEND_API_KEY locally they wait.
  check(Boolean(row?.notified_at), `email: alert sent through Resend (notified_at ${row?.notified_at ?? "empty: locally this needs RESEND_API_KEY and NOTIFY_TO in .dev.vars; without them the alert waits for the hourly retry, which is expected"})`);
  execFileSync("npx", ["wrangler", "d1", "execute", "DB", "--local", "--command", "DELETE FROM applications WHERE email = 'flow.test@example.com'"], { stdio: "ignore" });
} catch (err) {
  problems.push(`d1 check failed: ${err}`);
}

console.log(steps.join("\n"));
if (problems.length) {
  console.log(`\n${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
  process.exitCode = 1;
} else console.log("\nThe whole path works.");
