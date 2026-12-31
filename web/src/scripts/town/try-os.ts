// Try your AI OS (/ai-os#try). Every word and item is already in the HTML
// (components/town/aios/TryOs.astro); this only shows, hides and moves them:
// business type words, chosen modules, the mode, Approve / Send back with a
// short inline confirmation, the KPI grid spans, and the "Send me a version"
// link. Reads data attributes only; never imports src/data.
import { spans } from "./try-os-grid.ts";

type Mode = "shadow" | "assisted" | "auto";
type Res = "done" | "back";

const root = document.querySelector<HTMLElement>("[data-try]");
if (root) init(root);

function init(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const $$ = <T extends Element = HTMLElement>(sel: string) => [...root.querySelectorAll<T>(sel)];
  const form = $<HTMLFormElement>("[data-try-form]");
  const types = $$<HTMLInputElement>('input[name="try-type"]');
  const mods = $$<HTMLInputElement>('input[name="try-mod"]');
  const modes = $$<HTMLInputElement>('input[name="try-mode"]');
  const items = $$("[data-q]");
  const lists = { waiting: $("[data-list='waiting']"), done: $("[data-list='done']"), back: $("[data-list='back']") };
  const kpis = $("[data-kpis]");
  const live = $("[data-live]");
  const send = document.querySelector<HTMLAnchorElement>("[data-send-version]");
  const d = root.dataset;

  const res = new Map<string, Res>();
  const timers = new Map<string, number>();

  const chosen = () => new Set(mods.filter((m) => m.checked).map((m) => m.value));
  const mode = () => (modes.find((m) => m.checked)?.value ?? "assisted") as Mode;
  const type = () => types.find((t) => t.checked) ?? types[0]!;

  function words() {
    const t = type().dataset;
    for (const el of $$("[data-company]")) el.textContent = t.company ?? "";
    root.querySelector(".ui-title")!.textContent = `${t.company}${d.suffix ?? ""}`;
    for (const el of $$("[data-w]")) el.textContent = (el.dataset.w === "customers" ? t.customers : t.customer) ?? "";
  }

  function place() {
    const on = chosen();
    const m = mode();
    root.dataset.mode = m;
    $("[data-mode-name]").textContent = modes.find((x) => x.checked)?.dataset.label ?? "";
    for (const line of $$("[data-mode-line]")) line.hidden = line.dataset.modeLine !== m;
    for (const el of $$("[data-mod]")) el.hidden = !on.has(el.dataset.mod!);
    const count = { waiting: 0, done: 0, back: 0 };
    for (const it of items) {
      const key = it.dataset.q!;
      const r = res.get(key);
      const list = r ?? (m === "auto" && it.dataset.big !== "true" ? "done" : "waiting");
      it.querySelector("[data-how]")!.textContent =
        r === "done" ? d.howApproved! : r === "back" ? d.howBack! : list === "done" ? d.howAuto! : "";
      lists[list].append(it);
      if (on.has(it.dataset.mod!)) count[list]++;
    }
    for (const [k, n] of Object.entries(count)) {
      for (const el of $$(`[data-count="${k}"]`)) el.textContent = String(n);
      $(`[data-empty="${k}"]`).hidden = n > 0;
    }
    // KPI spans: chosen modules' cards plus "Waiting for a person", never one alone on a row.
    const cards = [...kpis.children].filter((c) => !(c as HTMLElement).hidden) as HTMLElement[];
    const wide = spans(cards.length, 3);
    const narrow = spans(cards.length, 2);
    cards.forEach((c, i) => {
      c.style.setProperty("--sw", String(wide[i]));
      c.style.setProperty("--sn", String(narrow[i]));
    });
    if (send) {
      const names = mods.filter((x) => x.checked).map((x) => x.dataset.label).join(", ");
      const task = (send.dataset.task ?? "").replace("{type}", type().dataset.label ?? "").replace("{modules}", names);
      send.href = `/talk?task=${encodeURIComponent(task)}`;
    }
  }

  function clearPending() {
    for (const t of timers.values()) clearTimeout(t);
    timers.clear();
    for (const it of items) delete it.dataset.pending;
  }

  form.addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    const keep = $("[data-try-keep]");
    keep.textContent = "";
    if (input.name === "try-mod" && !mods.some((m) => m.checked)) {
      input.checked = true;
      keep.textContent = d.keepOne ?? "";
      return;
    }
    if (input.name === "try-type") words();
    if (input.name === "try-mode") {
      clearPending();
      res.clear();
      live.textContent = "";
    }
    place();
  });

  root.addEventListener("click", (e) => {
    const btn = (e.target as Element).closest<HTMLButtonElement>("[data-act]");
    if (!btn) return;
    const it = btn.closest<HTMLElement>("[data-q]")!;
    const key = it.dataset.q!;
    if (it.dataset.pending) return;
    const act = btn.dataset.act as Res;
    const note = act === "done" ? d.approved! : d.sentBack!;
    it.dataset.pending = act;
    it.querySelector("[data-confirm]")!.textContent = note;
    live.textContent = "";
    requestAnimationFrame(() => (live.textContent = note));
    // Keep focus inside the item while the confirmation shows.
    it.querySelector<HTMLElement>("[data-confirm]")!.tabIndex = -1;
    it.querySelector<HTMLElement>("[data-confirm]")!.focus();
    timers.set(
      key,
      window.setTimeout(() => {
        timers.delete(key);
        delete it.dataset.pending;
        res.set(key, act);
        place();
        // Focus the next item that waits, or the queue heading when none is left.
        const next = [...lists.waiting.children].find((c) => !(c as HTMLElement).hidden && !(c as HTMLElement).dataset.pending);
        (next?.querySelector<HTMLElement>("[data-act]") ?? $<HTMLElement>("#try-q-title")).focus();
      }, 1200),
    );
  });

  for (const el of $$<HTMLInputElement | HTMLButtonElement>("input, button")) el.disabled = false;
  words();
  place();
}
