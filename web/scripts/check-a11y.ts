// Accessibility smoke test of the built site in headless Chrome: every page in
// dist/ is loaded and checked for the faults a machine can find reliably.
//   - images without alt; links and buttons without an accessible name
//   - form fields without a label; duplicate ids
//   - aria-labelledby / aria-describedby / aria-controls / for pointing at missing ids
//   - focusable elements inside aria-hidden; positive tabindex; missing lang
// It doesn't replace a person with a screen reader, or the contrast tests in
// test/town-palette.test.ts.
//
//   python3 -m http.server 4399 --directory dist   (in another terminal)
//   node scripts/check-a11y.ts [baseUrl]
import { spawn } from "node:child_process";
import { readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const base = process.argv[2] ?? "http://localhost:4399";
const dist = fileURLToPath(new URL("../dist", import.meta.url));
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const pages = walk(dist)
  .filter((f) => f.endsWith(".html"))
  .map((f) => "/" + relative(dist, f).replace(/index\.html$/, ""));

const PORT = 9345;
const profile = join(tmpdir(), `actuateops-a11y-${process.pid}`);
const chrome = spawn(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ["--headless=new", "--no-first-run", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "about:blank"],
  { stdio: "ignore" },
);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Runs inside the page; returns a list of problems.
const AUDIT = `(() => {
  const out = [];
  const name = (el) => {
    const by = el.getAttribute("aria-labelledby");
    if (by) return by.split(/\\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim();
    const label = el.getAttribute("aria-label") || el.getAttribute("title");
    if (label) return label.trim();
    let text = "";
    const visit = (n) => {
      if (n.nodeType === 3) text += n.textContent;
      else if (n.nodeType === 1) {
        if (n.tagName === "IMG") text += n.getAttribute("alt") ?? "";
        else if (n.tagName === "svg" || n.tagName === "SVG") text += n.querySelector("title")?.textContent ?? n.getAttribute("aria-label") ?? "";
        else if (n.getAttribute("aria-hidden") !== "true") n.childNodes.forEach(visit);
      }
    };
    el.childNodes.forEach(visit);
    return text.trim();
  };
  const where = (el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\\s+/).slice(0, 2).join(".") : "");
  if (!document.documentElement.lang) out.push("html has no lang");
  document.querySelectorAll("img").forEach((el) => { if (!el.hasAttribute("alt")) out.push("img without alt: " + el.getAttribute("src")); });
  document.querySelectorAll("a[href], button, [role=button], [role=link], summary").forEach((el) => {
    // Hidden duplicates (aria-hidden + tabindex -1, e.g. a card's picture link) are fine.
    if (el.closest("[aria-hidden=true]")) return;
    if (!name(el)) out.push("no accessible name: " + where(el) + " " + (el.getAttribute("href") ?? ""));
  });
  document.querySelectorAll("input, select, textarea").forEach((el) => {
    if (el.type === "hidden" || el.closest("[aria-hidden=true]")) return;
    const ok = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.closest("label") || (el.id && document.querySelector('label[for="' + el.id + '"]'));
    if (!ok) out.push("field without label: " + where(el) + " name=" + el.name);
  });
  const ids = new Map();
  document.querySelectorAll("[id]").forEach((el) => ids.set(el.id, (ids.get(el.id) ?? 0) + 1));
  ids.forEach((n, id) => { if (n > 1) out.push("duplicate id: " + id + " (" + n + ")"); });
  for (const attr of ["aria-labelledby", "aria-describedby", "aria-controls"]) {
    document.querySelectorAll("[" + attr + "]").forEach((el) => {
      for (const id of el.getAttribute(attr).split(/\\s+/)) if (id && !document.getElementById(id)) out.push(attr + " points at missing #" + id + " from " + where(el));
    });
  }
  document.querySelectorAll("label[for]").forEach((el) => { if (!document.getElementById(el.htmlFor)) out.push("label for missing #" + el.htmlFor); });
  const focusable = "a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select, textarea, [tabindex]:not([tabindex='-1'])";
  document.querySelectorAll("[aria-hidden=true]").forEach((el) => {
    el.querySelectorAll(focusable).forEach((f) => { if (f.getAttribute("tabindex") !== "-1") out.push("focusable inside aria-hidden: " + where(f)); });
  });
  document.querySelectorAll("[tabindex]").forEach((el) => { if (Number(el.getAttribute("tabindex")) > 0) out.push("positive tabindex: " + where(el)); });
  if (!document.querySelector("main")) out.push("no <main>");
  // Rendered text contrast: each visible element with its own text, against the
  // first solid background behind it (gradients and images are skipped).
  const rgb = (c) => { const m = c.match(/[\\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const behind = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.backgroundImage !== "none" && !s.backgroundImage.includes("grain")) return null;
      const c = rgb(s.backgroundColor);
      if (c.a >= 0.95) return c;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };
  document.querySelectorAll("body *").forEach((el) => {
    if (el.closest("svg, [aria-hidden=true], .visually-hidden, script, style, noscript")) return;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own) return;
    const s = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) < 0.5 || box.width < 2 || box.height < 2) return;
    const bg = behind(el);
    if (!bg) return;
    const fg = rgb(s.color);
    if (fg.a < 0.5) return;
    const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
    const ratio = (hi + 0.05) / (lo + 0.05);
    const size = parseFloat(s.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) out.push("low contrast " + ratio.toFixed(2) + ": " + where(el) + " \\"" + el.textContent.trim().slice(0, 40) + "\\"");
  });
  return out;
})()`;

const problems: string[] = [];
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
  const pending = new Map<number, (m: { result?: { result?: { value?: unknown } } }) => void>();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(String(e.data));
    if (m.id) pending.get(m.id)?.(m);
  });
  const send = (method: string, params: object = {}) =>
    new Promise<{ result?: { result?: { value?: unknown } } }>((r) => {
      pending.set(++id, r);
      ws.send(JSON.stringify({ id, method, params }));
    });
  for (const width of [1440, 390]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 });
    for (const page of pages) {
      await send("Page.navigate", { url: base + page });
      await sleep(900);
      const m = await send("Runtime.evaluate", { expression: AUDIT, returnByValue: true });
      const found = (m.result?.result?.value as string[] | undefined) ?? ["audit failed to run"];
      for (const p of new Set(found)) problems.push(`${page} (${width}px): ${p}`);
    }
  }
  ws.close();
} finally {
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
if (problems.length) {
  console.log(`${problems.length} accessibility problem(s):\n- ${problems.join("\n- ")}`);
  process.exitCode = 1;
} else console.log(`Checked ${pages.length} pages at 1440 and 390 px: no accessibility problems found.`);
