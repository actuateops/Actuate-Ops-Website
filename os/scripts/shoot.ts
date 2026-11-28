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

const args = process.argv.slice(2);
const product = args[0] ?? "dental";
const ports: Record<string, number> = { dental: 5181, ca: 5182, events: 5183 };
const base = args.find((a) => a.startsWith("http")) ?? `http://localhost:${ports[product] ?? 5181}`;
const role = args.find((a) => a.startsWith("--role="))?.slice(7) ?? (product === "ca" ? "partner" : "owner");
const email = args.find((a) => a.startsWith("--email="))?.slice(8);
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const full = args.includes("--full");
const sizes = [
  ...(args.includes("--phone-only") ? [] : [{ name: "desktop", width: 1440, height: 900, mobile: false, dpr: 1 }]),
  ...(args.includes("--phone") || args.includes("--phone-only") ? [{ name: "phone", width: 390, height: 844, mobile: true, dpr: 2 }] : []),
];

/** Pages to visit; {name} is filled from the records found below. */
const PAGES: Record<string, [string, string][]> = {
  dental: [
    ["today", "/"],
    ["calendar", "/calendar?day={nextDay}"],
    ["patients", "/patients"],
    ["patient", "/patients/{patient}"],
    ["chart", "/patients/{patient}?tab=chart"],
    ["plans", "/patients/{patient}?tab=plans"],
    ["lab", "/lab"],
    ["stock", "/stock"],
    ["reports", "/reports"],
    ["queue", "/queue"],
    ["inbox", "/messages/{conversation}"],
    ["billing", "/billing"],
    ["invoice", "/billing/{invoice}"],
    ["settings", "/settings/clinic"],
    ["assistant", "/settings/assistant"],
    ["import", "/import/patient"],
    ["public-invoice", "/p/invoice/{invoiceToken}"],
    ["public-rx", "/p/rx/{rxToken}"],
    ["book", "/book"],
  ],
  ca: [
    ["today", "/"],
    ["clients", "/clients"],
    ["client", "/clients/{client}"],
    ["compliance", "/compliance"],
    ["work", "/work"],
    ["documents", "/documents"],
    ["document", "/documents/{doc}"],
    ["gst", "/gst?client={client}&period={lastMonth}"],
    ["notices", "/notices"],
    ["notice", "/notices/{notice}"],
    ["dsc", "/dsc"],
    ["reports", "/reports"],
    ["queue", "/queue"],
    ["inbox", "/messages/{conversation}"],
    ["billing", "/billing"],
    ["settings", "/settings/firm"],
    ["public-portal", "/p/portal/{portalToken}"],
  ],
  events: [
    ["today", "/"],
    ["enquiries", "/enquiries"],
    ["enquiry", "/enquiries/{enquiry}"],
    ["proposals", "/proposals"],
    ["proposal", "/proposals/{proposal}"],
    ["events", "/events"],
    ["event", "/events/{wedding}"],
    ["guests", "/events/{wedding}?tab=guests"],
    ["money", "/events/{wedding}?tab=money"],
    ["vendors", "/vendors"],
    ["checkin", "/checkin/{engagement}"],
    ["reports", "/reports"],
    ["queue", "/queue"],
    ["inbox", "/messages/{conversation}"],
    ["billing", "/billing"],
    ["public-proposal", "/p/proposal/{proposalToken}"],
    ["public-pass", "/p/pass/{passToken}"],
    ["enquire", "/enquire"],
  ],
  // A new install, before set-up: the wizard, and the two pages its steps open.
  install: [
    ["setup", "/"],
    ["setup-import", "/import/{importEntity}"],
    ["setup-team", "/settings/team"],
  ],
};

/** Finds records to open, from inside the signed-in page. */
const FIND: Record<string, string> = {
  dental: `(async () => {
    const j = (p) => fetch('/api' + p).then(r => r.json());
    const boot = await j('/boot');
    const d = new Date(boot.today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + (d.getUTCDay() === 6 ? 2 : 1));
    const patient = (await j('/r/patient?q=priya')).items[0].id;
    const invoice = (await j('/r/invoice?status=part_paid&limit=1')).items[0]?.id ?? (await j('/r/invoice?limit=1')).items[0].id;
    const view = await j('/billing/invoices/' + invoice);
    const rx = (await j('/r/prescription?limit=1')).items[0].id;
    const rxLink = await j('/dental/prescriptions/' + rx + '/link');
    const conversation = (await j('/conversations')).items.find(c => c.drafts > 0)?.id ?? (await j('/conversations')).items[0].id;
    return { patient, invoice, invoiceToken: view.link.split('/p/invoice/')[1], rxToken: rxLink.link.split('/p/rx/')[1], conversation, nextDay: d.toISOString().slice(0, 10) };
  })()`,
  ca: `(async () => {
    const j = (p, o) => fetch('/api' + p, o).then(r => r.json());
    const boot = await j('/boot');
    const d = new Date(boot.today.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1);
    const client = (await j('/r/client?q=shreeji')).items[0].id;
    const doc = (await j('/r/doc?status=needs_review&parent=' + client)).items[0].id;
    const notice = (await j('/r/notice?q=asmt')).items[0].id;
    const portal = await j('/ca/clients/' + client + '/portal', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    const conversation = (await j('/conversations')).items[0].id;
    return { client, doc, notice, lastMonth: d.toISOString().slice(0, 7), portalToken: portal.link.split('/p/portal/')[1], conversation };
  })()`,
  events: `(async () => {
    const j = (p) => fetch('/api' + p).then(r => r.json());
    const enquiry = (await j('/r/enquiry?status=proposal&limit=1')).items[0].id;
    const proposal = (await j('/r/proposal?status=accepted&q=ishita')).items[0].id;
    const sent = (await j('/r/proposal?status=sent&limit=1')).items[0].id;
    const pv = await j('/events/proposals/' + sent);
    const wedding = (await j('/r/event?q=ishita')).items[0].id;
    const engagement = (await j('/r/event?q=engagement')).items[0].id;
    const guest = (await j('/r/guest?parent=' + wedding + '&status=yes&limit=1')).items[0].id;
    const pass = await j('/events/guests/' + guest + '/pass');
    const conversation = (await j('/conversations')).items[0].id;
    return { enquiry, proposal, proposalToken: pv.link.split('/p/proposal/')[1], wedding, engagement, passToken: pass.link.split('/p/pass/')[1], conversation };
  })()`,
};

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9334;
const profile = join(tmpdir(), `suvriti-os-shoot-${process.pid}`);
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
  let pages = PAGES[product] ?? [];
  if (email) {
    const who = JSON.stringify(email);
    const ok = await cdp.eval<boolean>(`(async () => {
      const p = (u, b) => fetch('/api' + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
      const r = await p('/auth/code', { email: ${who} });
      return !!r.devCode && (await p('/auth/verify', { email: ${who}, code: r.devCode })).ok === true;
    })()`);
    if (!ok) throw new Error(`couldn't sign in as ${email}: is DEV_SHOW_CODES=1 in the install's .dev.vars?`);
    const boot = await cdp.eval<{ product: string; setupDone: boolean }>(`fetch('/api/boot').then(r => r.json())`);
    ids = { importEntity: ({ dental: "patient", ca: "client", events: "vendor" } as Record<string, string>)[boot.product] ?? "patient" };
    // Before set-up: the wizard. After: the product's pages that need no
    // records, as a new client sees them on day one.
    pages = boot.setupDone ? (PAGES[boot.product] ?? []).filter(([, path]) => !path.includes("{")) : PAGES.install!;
    report.push(`signed in as ${email} (${boot.product}, ${boot.setupDone ? "set up" : "not set up yet"})`);
  } else {
    const signed = await cdp.eval<number>(`fetch('/api/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: ${JSON.stringify(role)} }) }).then(r => r.status)`);
    if (signed !== 200) throw new Error(`demo sign-in as ${role} answered ${signed}`);
    ids = await cdp.eval<Record<string, string>>(FIND[product]!);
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
        const height = await cdp.eval<number>("document.documentElement.scrollHeight");
        let n = 1;
        for (let y = size.height; y < height && n < 12; y += size.height - 80, n++) {
          await cdp.eval(`window.scrollTo({ top: ${y}, behavior: "instant" })`);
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
