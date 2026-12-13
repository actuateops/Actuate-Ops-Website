// Headless Chrome checks for the site.
//
//   node scripts/shoot.ts [baseUrl] [--reduced] [--wait=ms] [--full] [--pages=/c,/c/how]
//
// For each page at desktop (1440×900) and phone (390×844) size it:
// - saves a screenshot to shots/<page>-<size>[-reduced].png,
// - reports console errors, uncaught exceptions and sideways scrolling,
// - checks the hero scene is running (its canvas exists) on the home page.
// Then it loads the home page with JavaScript off and checks it still reads.
//
// Needs Google Chrome and the dev server (npm run dev) or `wrangler dev`.

import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith("--")) ?? "http://localhost:4321";
const reduced = args.includes("--reduced");
const full = args.includes("--full");
const wait = Number(args.find((a) => a.startsWith("--wait="))?.slice(7) ?? 2600);
const only = args.find((a) => a.startsWith("--pages="))?.slice(8);
const defaultPages = [
  { name: "home", path: "/" },
  { name: "how", path: "/how" },
  { name: "industries", path: "/for" },
  { name: "industry", path: "/for/clinics" },
  { name: "examples", path: "/examples" },
  { name: "example", path: "/examples/distributor-quotes" },
  { name: "about", path: "/about" },
  { name: "talk", path: "/talk" },
  { name: "privacy", path: "/privacy" },
  { name: "404", path: "/no-such-page" },
];
// --pages: just these addresses, each named after its path ("/c/how" -> "c-how").
const pages = only
  ? only.split(",").map((path) => ({ name: path.replace(/^\//, "").replace(/\//g, "-") || "root", path }))
  : defaultPages;
const sizes = [
  { name: "desktop", width: 1440, height: 900, mobile: false, dpr: 1 },
  { name: "phone", width: 390, height: 844, mobile: true, dpr: 2 },
];

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9333;
const profile = join(tmpdir(), `actuateops-shoot-${process.pid}`);
const outDir = fileURLToPath(new URL("../shots/", import.meta.url));
mkdirSync(outDir, { recursive: true });

const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--hide-scrollbars",
    "--no-first-run",
    "--no-default-browser-check",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pageSocket(): Promise<string> {
  for (let i = 0; i < 50; i++) {
    try {
      const list = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      /* not up yet */
    }
    await sleep(200);
  }
  throw new Error("Chrome didn't start");
}

class Cdp {
  private id = 0;
  private pending = new Map<number, (v: { result?: unknown; error?: { message: string } }) => void>();
  readonly events: { method: string; params: Record<string, unknown> }[] = [];
  private ws: WebSocket;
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
    return new Promise((resolve, reject) =>
      this.pending.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result as T))),
    );
  }
  async eval<T>(expression: string): Promise<T> {
    const r = await this.send<{ result: { value: T }; exceptionDetails?: unknown }>("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) throw new Error(`eval failed: ${JSON.stringify(r.exceptionDetails)}`);
    return r.result.value;
  }
  async shot(file: string) {
    const s = await this.send<{ data: string }>("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(outDir, file), Buffer.from(s.data, "base64"));
  }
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
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  if (reduced) {
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  }

  for (const size of sizes) {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: size.width,
      height: size.height,
      deviceScaleFactor: size.dpr,
      mobile: size.mobile,
    });
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: size.mobile });
    for (const page of pages) {
      cdp.events.length = 0;
      await cdp.send("Page.navigate", { url: `${base}${page.path}` });
      await sleep(page.name === "home" ? wait : 900);
      const state = await cdp.eval<{ overflow: number; canvases: number; h1: string; fonts: string[] }>(`(async () => {
        await document.fonts.ready;
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          canvases: document.querySelectorAll(".hero-art canvas").length,
          h1: document.querySelector("h1, h2")?.innerText.trim() ?? "",
          fonts: [...document.fonts].filter(f => f.status === "loaded").map(f => f.family),
        };
      })()`);
      const file = `${page.name}-${size.name}${reduced ? "-reduced" : ""}.png`;
      await cdp.shot(file);
      // --full: scroll down a screen at a time, saving each screen.
      if (full) {
        const height = await cdp.eval<number>("document.documentElement.scrollHeight");
        let n = 1;
        for (let y = size.height; y < height && n < 40; y += size.height, n++) {
          await cdp.eval(`window.scrollTo({ top: ${y}, behavior: "instant" })`);
          await sleep(900);
          await cdp.shot(file.replace(".png", `-${String(n).padStart(2, "0")}.png`));
        }
      }

      const errors = cdp.events
        .filter(
          (e) =>
            e.method === "Runtime.exceptionThrown" ||
            (e.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(e.params.type as string)) ||
            (e.method === "Log.entryAdded" &&
              (e.params.entry as { level: string; url?: string }).level === "error" &&
              // The 404 page is meant to answer 404.
              !(page.name === "404" && /404/.test(JSON.stringify(e.params)))),
        )
        .map((e) => JSON.stringify(e.params).slice(0, 300));

      report.push(
        `${page.name.padEnd(7)} ${size.name.padEnd(7)} overflow=${state.overflow}px canvases=${state.canvases} heading="${state.h1}" fonts=[${state.fonts.join(", ")}] -> shots/${file}`,
      );
      if (state.overflow > 0) problems.push(`${page.name}/${size.name}: scrolls sideways by ${state.overflow}px`);
      if (page.name === "home" && state.canvases !== 1) problems.push(`${page.name}/${size.name}: hero scene isn't running`);
      for (const e of errors) problems.push(`${page.name}/${size.name}: ${e}`);
    }
  }

  // Without JavaScript the page must still read well.
  if (!only) {
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send("Emulation.setScriptExecutionDisabled", { value: true });
  await cdp.send("Page.navigate", { url: `${base}/` });
  await sleep(1500);
  await cdp.send("Emulation.setScriptExecutionDisabled", { value: false });
  const nojs = await cdp.eval<{ h1: string; cards: number }>(`({
    h1: document.querySelector("h1").innerText.trim(),
    cards: document.querySelectorAll(".day-card").length,
  })`);
  await cdp.shot("nojs-desktop.png");
  report.push(`no JavaScript: ${JSON.stringify(nojs)} -> shots/nojs-desktop.png`);
  if (!nojs.h1 || nojs.cards !== 3) problems.push(`without JavaScript: ${JSON.stringify(nojs)}`);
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
} else {
  console.log("\nNo problems found.");
}
