// Screenshots a page screen by screen with headless Chrome over CDP, scrolling
// with real mouse-wheel events so scroll-driven animations run.
//
// Usage (add --width=820 for a tablet-sized window):
//   node docs/redesign/tools/shoot.mjs <url> <name> [--screens=6] [--phone] [--wait=2500]
// Env:
//   CDP_PORT   Chrome debugging port (default 9400). Use a different one per parallel run.
// Output: docs/redesign/shots/<name>-<desktop|phone>-NN.jpg (git-ignored)
import { spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const [url, name, ...flags] = process.argv.slice(2);
if (!url || !name) {
  console.error('Usage: node shoot.mjs <url> <name> [--screens=6] [--phone] [--wait=2500]');
  process.exit(1);
}
const opt = Object.fromEntries(flags.map((f) => {
  const [k, v] = f.replace(/^--/, '').split('=');
  return [k, v ?? true];
}));
const phone = Boolean(opt.phone);
// --width=820 shoots a tablet-sized window (desktop emulation).
const W = opt.width ? Number(opt.width) : phone ? 390 : 1440;
const H = phone ? 844 : 900;
const SCREENS = Number(opt.screens ?? 6);
const WAIT = Number(opt.wait ?? 2500);
const PORT = Number(process.env.CDP_PORT ?? 9400);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '..', 'shots');
await mkdir(OUT, { recursive: true });

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/ao-shoot-${PORT}`,
  '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--mute-audio',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  `--window-size=${W},${H}`, 'about:blank',
], { stdio: 'ignore' });

let wsUrl;
for (let i = 0; i < 100 && !wsUrl; i++) {
  try {
    wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl;
  } catch {
    await sleep(200);
  }
}
if (!wsUrl) {
  console.error('Chrome did not start');
  chrome.kill();
  process.exit(1);
}
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let nextId = 0;
const pending = new Map();
const listeners = new Set();
const consoleErrors = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) rej(new Error(msg.error.message));
    else res(msg.result);
    return;
  }
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
  for (const l of listeners) l(msg);
};
const send = (method, params = {}, sessionId) => {
  const id = ++nextId;
  ws.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((res, rej) => pending.set(id, { res, rej }));
};
const waitEvent = (sessionId, method, ms) => new Promise((res) => {
  const l = (m) => {
    if (m.sessionId === sessionId && m.method === method) {
      clearTimeout(t);
      listeners.delete(l);
      res(true);
    }
  };
  const t = setTimeout(() => { listeners.delete(l); res(false); }, ms);
  listeners.add(l);
});
const evalJS = async (sessionId, expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result?.value;

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: phone }, sessionId);
if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true }, sessionId);
const loaded = waitEvent(sessionId, 'Page.loadEventFired', 20000);
await send('Page.navigate', { url }, sessionId);
await loaded;
await sleep(WAIT);
const kind = phone ? 'phone' : 'desktop';
for (let i = 0; i < SCREENS; i++) {
  if (i > 0) {
    const before = await evalJS(sessionId, 'window.scrollY');
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W / 2, y: H / 2, deltaX: 0, deltaY: H * 0.9 }, sessionId);
    await sleep(900);
    const after = await evalJS(sessionId, 'window.scrollY');
    if (after === before) {
      await evalJS(sessionId, `window.scrollBy(0, ${H * 0.9})`);
      await sleep(600);
    }
    await sleep(WAIT);
  }
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 75 }, sessionId);
  const file = path.join(OUT, `${name}-${kind}-${String(i + 1).padStart(2, '0')}.jpg`);
  await writeFile(file, Buffer.from(data, 'base64'));
  console.log(file);
}
const info = await evalJS(sessionId, 'JSON.stringify({height: document.documentElement.scrollHeight, h1: document.querySelectorAll("h1").length})');
console.log('page', info);
console.log(consoleErrors.length ? `CONSOLE ERRORS:\n${consoleErrors.join('\n')}` : 'no console errors');
ws.close();
chrome.kill();
process.exit(0);
