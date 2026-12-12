// Headless Chrome screenshots of a running demo, page by page.
//
//   node scripts/shoot.ts <product> [baseUrl] [--role=owner] [--only=a,b] [--phone] [--full]
//   node scripts/shoot.ts install http://localhost:5189 --email=owner@example.in [--phone]
//
// It signs in with the demo's one-click role sign-in, finds real records to
// open (a patient, an invoice, a guest's pass…), and for each page saves
// shots/<product>-<page>-<size>.png and reports console errors, uncaught
// exceptions, failed API calls and sideways scrolling.
//
// With --email it signs in to a new local install instead (one made with
// new-client --local, which shows sign-in codes on screen) and shoots the
// set-up wizard a client's owner sees first.
//
// Needs Google Chrome and the demo's dev server (npm run dev:dental etc).

import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SHOOT } from "./shoot/index.ts";

const args = process.argv.slice(2);
const product = args[0] ?? "dental";
const known = SHOOT[product];
if (!known && product !== "install") {
  console.error(`Unknown product "${product}". Try one of: ${Object.keys(SHOOT).join(", ")}, or install.`);
  process.exit(1);
}
const base = args.find((a) => a.startsWith("http")) ?? `http://localhost:${known?.port ?? 5181}`;
const role = args.find((a) => a.startsWith("--role="))?.slice(7) ?? known?.role ?? "owner";
const email = args.find((a) => a.startsWith("--email="))?.slice(8);
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const full = args.includes("--full");
const sizes = [
  ...(args.includes("--phone-only") ? [] : [{ name: "desktop", width: 1440, height: 900, mobile: false, dpr: 1 }]),
  ...(args.includes("--phone") || args.includes("--phone-only") ? [{ name: "phone", width: 390, height: 844, mobile: true, dpr: 2 }] : []),
];

// A new install, before set-up: the wizard, and the two pages its steps open.
const INSTALL_PAGES: [string, string][] = [
  ["setup", "/"],
  ["setup-import", "/import/{importEntity}"],
  ["setup-team", "/settings/team"],
];

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
// Chrome's debugging port: one per demo, so shoots of different products can run at the same time.
const PORT = Number(process.env.SHOOT_CDP_PORT) || 9334 + Math.max(0, (Number(new URL(base).port) || 5181) - 5181);
const profile = join(tmpdir(), `actuateops-os-shoot-${process.pid}`);
const outDir = fileURLToPath(new URL("../shots/", import.meta.url).href);
mkdirSync(outDir, { recursive: true });
const chrome = spawn(CHROME, ["--headless=new", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pageSocket(): Promise<string> {
  for (let i = 0; i < 50; i++) {
    try {
      const list = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // not up yet
    }
    await sleep(200);
  }
  throw new Error("Chrome didn't start");
}

class Cdp {
  id = 0;
  pending = new Map<number, (v: { result?: unknown; error?: { message: string } }) => void>();
  events: { method: string; params: Record<string, unknown> }[] = [];
  ws: WebSocket;
  constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (e) => {
      const msg = JSON.parse(String(e.data));
      if (msg.id && this.pending.has(msg.id)) {
        this.pending.get(msg.id)!(msg);
        this.pending.delete(msg.id);
      } else if (msg.method) this.events.push(msg);
    });
  }
  send<T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result as T))));
  }
  async eval<T>(expression: string): Promise<T> {
    const r = await this.send<{ result: { value: T }; exceptionDetails?: unknown }>("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(`eval failed: ${JSON.stringify(r.exceptionDetails).slice(0, 400)}`);
    return r.result.value;
  }
  async shot(file: string) {
    const s = await this.send<{ data: string }>("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(outDir, file), Buffer.from(s.data, "base64"));
  }
}

/** Waits until nothing on the page says it's loading. */
async function settle(cdp: Cdp) {
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    const busy = await cdp.eval<boolean>(`!!document.querySelector('.loading') || !document.querySelector('h1')`);
    if (!busy) break;
  }
  await sleep(400);
}

const problems: string[] = [];
const report: string[] = [];
try {
  const ws = new WebSocket(await pageSocket());
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  const cdp = new Cdp(ws);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");
  await cdp.send("Network.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  // The sign-in page, signed out.
  await cdp.send("Page.navigate", { url: `${base}/` });
  await settle(cdp);
  if (!only || only.includes("signin")) await cdp.shot(`${product}-signin-desktop.png`);
  let ids: Record<string, string> = {};
  let pages = known?.pages ?? [];
  if (email) {
    const who = JSON.stringify(email);
    const ok = await cdp.eval<boolean>(`(async () => {
      const p = (u, b) => fetch('/api' + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
      const r = await p('/auth/code', { email: ${who} });
      return !!r.devCode && (await p('/auth/verify', { email: ${who}, code: r.devCode })).ok === true;
    })()`);
    if (!ok) throw new Error(`couldn't sign in as ${email}: is DEV_SHOW_CODES=1 in the install's .dev.vars?`);
    const boot = await cdp.eval<{ product: string; setupDone: boolean }>(`fetch('/api/boot').then(r => r.json())`);
    ids = { importEntity: SHOOT[boot.product]?.importEntity ?? "patient" };
    // Before set-up: the wizard. After: the product's pages that need no
    // records, as a new client sees them on day one.
    pages = boot.setupDone ? (SHOOT[boot.product]?.pages ?? []).filter(([, path]) => !path.includes("{")) : INSTALL_PAGES;
    report.push(`signed in as ${email} (${boot.product}, ${boot.setupDone ? "set up" : "not set up yet"})`);
  } else {
    const signed = await cdp.eval<number>(`fetch('/api/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: ${JSON.stringify(role)} }) }).then(r => r.status)`);
    if (signed !== 200) throw new Error(`demo sign-in as ${role} answered ${signed}`);
    ids = known?.find ? await cdp.eval<Record<string, string>>(known.find) : {};
    report.push(`signed in as ${role}; records: ${JSON.stringify(ids)}`);
  }

  for (const size of sizes) {
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: size.dpr, mobile: size.mobile });
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: size.mobile });
    for (const [name, raw] of pages) {
      if (only && !only.includes(name)) continue;
      const path = raw.replace(/\{(\w+)\}/g, (_, k: string) => ids[k] ?? `missing-${k}`);
      cdp.events.length = 0;
      await cdp.send("Page.navigate", { url: `${base}${path}` });
      await settle(cdp);
      const state = await cdp.eval<{ overflow: number; h1: string }>(`({ overflow: document.documentElement.scrollWidth - window.innerWidth, h1: document.querySelector('h1')?.innerText.trim() ?? '' })`);
      const file = `${product}-${name}-${size.name}.png`;
      await cdp.shot(file);
      if (full) {
        // The page itself scrolls in the back office; the website scrolls its main column (.main, or .p-main on phones).
        const scroller = `(() => { const d = document.scrollingElement; return d.scrollHeight > d.clientHeight + 1 ? d : [...document.querySelectorAll('.main, .p-main')].find((e) => e.scrollHeight > e.clientHeight + 1) ?? d; })()`;
        const { height, view } = await cdp.eval<{ height: number; view: number }>(`(() => { const s = ${scroller}; return { height: s.scrollHeight, view: s.clientHeight }; })()`);
        let n = 1;
        for (let y = view; y < height && n < 12; y += view - 80, n++) {
          await cdp.eval(`${scroller}.scrollTo({ top: ${y}, behavior: "instant" })`);
          await sleep(500);
          await cdp.shot(file.replace(".png", `-${String(n).padStart(2, "0")}.png`));
        }
      }
      const errors = cdp.events
        .filter(
          (e) =>
            e.method === "Runtime.exceptionThrown" ||
            (e.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(e.params.type as string)) ||
            (e.method === "Network.responseReceived" && Number((e.params.response as { status: number }).status) >= 400 && String((e.params.response as { url: string }).url).includes("/api/")),
        )
        .map((e) => (e.method === "Network.responseReceived" ? `${(e.params.response as { status: number }).status} ${(e.params.response as { url: string }).url}` : JSON.stringify(e.params).slice(0, 400)));
      report.push(`${name.padEnd(16)} ${size.name.padEnd(7)} overflow=${state.overflow}px h1="${state.h1}" -> shots/${file}`);
      if (state.overflow > 0) {
        // Which elements stick out, deepest first.
        const wide = await cdp.eval<string[]>(`[...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && ![...e.children].some(c => c.getBoundingClientRect().right > innerWidth + 1)).slice(0, 4).map(e => e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ').join('.') : '') + ' right=' + Math.round(e.getBoundingClientRect().right))`);
        problems.push(`${name}/${size.name}: scrolls sideways by ${state.overflow}px (${wide.join("; ")})`);
      }
      if (!state.h1) problems.push(`${name}/${size.name}: no heading`);
      for (const e of errors) problems.push(`${name}/${size.name}: ${e}`);
    }
  }
  ws.close();
} catch (err) {
  problems.push(String(err));
} finally {
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
console.log(report.join("\n"));
if (problems.length) {
  console.log(`\n${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
  process.exitCode = 1;
} else console.log("\nNo problems found.");
