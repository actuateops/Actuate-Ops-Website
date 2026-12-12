// The X-ray form: sends the description to /api/xray and draws the result.
// Everything from the server is inserted as text, never as HTML.

import { checkInput, LIMITS, type Xray } from "../lib/xray.ts";
import { turnstile, type Widget } from "./turnstile.ts";

// Only when the feature is switched on (XRAY_LIVE_ON_SITE in data/site.ts).
const root = document.querySelector<HTMLElement>('[data-xray="live"]');

export const XRAY_STORAGE_KEY = "actuateops-xray";

if (root) {
  const form = root.querySelector<HTMLFormElement>("[data-xray-form]")!;
  const text = form.querySelector<HTMLTextAreaElement>("textarea")!;
  const count = root.querySelector<HTMLElement>("[data-xray-count]")!;
  const error = root.querySelector<HTMLElement>("[data-xray-error]")!;
  const submit = root.querySelector<HTMLButtonElement>("[data-xray-submit]")!;
  const output = root.querySelector<HTMLElement>("[data-xray-output]")!;
  const empty = root.querySelector<HTMLElement>("[data-xray-empty]")!;
  const result = root.querySelector<HTMLElement>("[data-xray-result]")!;
  const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  let widget: Widget | null = null;
  let busy = false;

  const ensureWidget = () => (widget ??= turnstile(q("[data-turnstile]"), root.dataset.sitekey ?? "", "xray"));
  text.addEventListener("focus", ensureWidget, { once: true });

  const updateCount = () => (count.textContent = `${text.value.length} / ${LIMITS.inputMax}`);
  text.addEventListener("input", () => {
    updateCount();
    error.textContent = "";
    text.removeAttribute("aria-invalid");
  });
  for (const b of root.querySelectorAll<HTMLButtonElement>("[data-suggest]")) {
    b.addEventListener("click", () => {
      text.value = b.dataset.suggest ?? "";
      updateCount();
      ensureWidget();
      text.focus();
    });
  }

  const ownerLabel = { software: "Software", ai: "AI", person: "You" } as const;

  function draw(x: Xray, source: string) {
    q("[data-xray-source]").textContent = source === "model" ? "First sketch" : "Sample X-ray: the live model isn't switched on here";
    q("[data-xray-workflow]").textContent = x.workflow;
    const ai = x.steps.filter((s) => s.owner === "ai").length;
    const person = x.steps.filter((s) => s.owner === "person").length;
    q("[data-xray-tally]").textContent = `${x.steps.length} steps: ${ai} for AI, ${person} for a person, ${x.steps.length - ai - person} plain software.`;

    const steps = q<HTMLOListElement>("[data-xray-steps]");
    steps.replaceChildren(
      ...x.steps.map((s, i) => {
        const li = document.createElement("li");
        li.className = `xray-step step-${s.owner}`;
        li.style.setProperty("--i", String(i));
        const n = document.createElement("span");
        n.className = "xray-step-n";
        n.textContent = String(i + 1).padStart(2, "0");
        const body = document.createElement("div");
        const h = document.createElement("h4");
        h.textContent = s.name;
        const p = document.createElement("p");
        p.textContent = s.why;
        body.append(h, p);
        if (s.exceptions.length) {
          const ex = document.createElement("p");
          ex.className = "xray-ex";
          ex.textContent = `Exceptions: ${s.exceptions.join(" · ")}`;
          body.append(ex);
        }
        const tag = document.createElement("b");
        tag.className = `own own-${s.owner === "person" ? "you" : s.owner}`;
        tag.textContent = ownerLabel[s.owner];
        li.append(n, body, tag);
        return li;
      }),
    );

    q("[data-xray-watch]").replaceChildren(
      ...x.watch.map((w) => {
        const li = document.createElement("li");
        li.textContent = w;
        return li;
      }),
    );
    const impact = q("[data-xray-impact]");
    impact.replaceChildren(
      ...(["revenue", "cost", "risk"] as const).map((k) => {
        const div = document.createElement("div");
        const dt = document.createElement("dt");
        dt.textContent = k[0]!.toUpperCase() + k.slice(1);
        const dd = document.createElement("dd");
        dd.textContent = x.impact[k];
        div.append(dt, dd);
        return div;
      }),
    );
    q("[data-xray-tools]").textContent = x.tools.join(", ");
    q("[data-xray-sprint]").textContent = x.sprint;

    empty.hidden = true;
    result.hidden = false;
    output.classList.add("has-result");
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const problem = checkInput(text.value);
    if (problem) {
      error.textContent = problem;
      text.setAttribute("aria-invalid", "true");
      text.focus();
      return;
    }
    busy = true;
    submit.disabled = true;
    output.setAttribute("aria-busy", "true");
    output.classList.add("is-scanning");
    submit.firstElementChild!.textContent = "X-raying…";
    try {
      const token = await ensureWidget().token();
      const res = await fetch("/api/xray", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: text.value.trim(), token }),
      });
      const body = (await res.json().catch(() => ({}))) as { xray?: Xray; source?: string; error?: string };
      if (!res.ok || !body.xray) throw new Error(body.error ?? "Something went wrong. Please try again.");
      draw(body.xray, body.source ?? "sample");
      try {
        sessionStorage.setItem(XRAY_STORAGE_KEY, JSON.stringify({ text: text.value.trim(), xray: body.xray }));
      } catch {
        /* private mode: the apply form just won't be pre-filled */
      }
      document.dispatchEvent(new CustomEvent("xray-ready"));
      result.querySelector("h3")?.setAttribute("tabindex", "-1");
      (result.querySelector("h3") as HTMLElement | null)?.focus({ preventScroll: false });
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : "Something went wrong. Please try again.";
    } finally {
      busy = false;
      submit.disabled = false;
      submit.firstElementChild!.textContent = "X-ray this workflow";
      output.setAttribute("aria-busy", "false");
      output.classList.remove("is-scanning");
      widget?.reset();
    }
  });

  q("[data-xray-again]").addEventListener("click", () => {
    result.hidden = true;
    empty.hidden = false;
    output.classList.remove("has-result");
    text.select();
    text.focus();
  });
}
