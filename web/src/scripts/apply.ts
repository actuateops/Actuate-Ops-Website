// The "Talk to us" form: checks fields as the server would, sends them to
// /api/apply with a Turnstile token, and shows the confirmation.

import { APPLY_LIMITS, checkApplication } from "../lib/apply.ts";
import type { Xray } from "../lib/xray.ts";
import { turnstile, type Widget } from "./turnstile.ts";

const root = document.querySelector<HTMLElement>("[data-apply]");
const XRAY_STORAGE_KEY = "actuateops-xray";

if (root) {
  const form = root.querySelector<HTMLFormElement>("[data-apply-form]")!;
  const error = root.querySelector<HTMLElement>("[data-apply-error]")!;
  const submit = root.querySelector<HTMLButtonElement>("[data-apply-submit]")!;
  const done = root.querySelector<HTMLElement>("[data-apply-done]")!;
  const attached = root.querySelector<HTMLElement>("[data-apply-xray]")!;
  const attachedName = root.querySelector<HTMLElement>("[data-apply-xray-name]")!;
  let widget: Widget | null = null;
  let busy = false;

  const ensureWidget = () => (widget ??= turnstile(root.querySelector<HTMLElement>("[data-turnstile]")!, root.dataset.sitekey ?? "", "apply"));
  form.addEventListener("focusin", ensureWidget, { once: true });

  // A message started elsewhere on the site (the calculator on an industry
  // page links here with ?task=…) goes into the task field. Then the address
  // is tidied, so a reload or a shared link doesn't carry it.
  const params = new URLSearchParams(location.search);
  const started = params.get("task")?.trim();
  if (started) {
    const task = form.elements.namedItem("task") as HTMLTextAreaElement;
    if (!task.value.trim()) task.value = started.slice(0, APPLY_LIMITS.task);
    params.delete("task");
    const rest = params.toString();
    history.replaceState(history.state, "", `${location.pathname}${rest ? `?${rest}` : ""}${location.hash}`);
  }

  // Offer the X-ray made in this visit, and pre-fill the task from it.
  const readXray = (): { text: string; xray: Xray } | null => {
    try {
      return JSON.parse(sessionStorage.getItem(XRAY_STORAGE_KEY) ?? "null");
    } catch {
      return null;
    }
  };
  const offerXray = () => {
    const x = readXray();
    attached.hidden = !x;
    if (!x) return;
    attachedName.textContent = x.xray.workflow;
    const task = form.elements.namedItem("task") as HTMLTextAreaElement;
    if (!task.value.trim()) task.value = x.text;
  };
  offerXray();
  document.addEventListener("xray-ready", offerXray);

  const clearInvalid = () => {
    for (const el of form.querySelectorAll("[aria-invalid]")) el.removeAttribute("aria-invalid");
  };
  form.addEventListener("input", () => {
    error.textContent = "";
    clearInvalid();
  });

  const values = () => {
    const f = new FormData(form);
    const xray = (form.elements.namedItem("attachXray") as HTMLInputElement | null)?.checked && !attached.hidden ? readXray() : null;
    return {
      name: f.get("name"),
      email: f.get("email"),
      phone: f.get("phone") ?? "",
      business: f.get("business"),
      city: f.get("city") ?? "",
      team: f.get("team") ?? "",
      task: f.get("task"),
      mode: f.get("mode") ?? "",
      message: f.get("message") ?? "",
      consent: f.get("consent") === "on",
      website: f.get("website") ?? "",
      xray,
    };
  };

  const showError = (field: string, message: string) => {
    error.textContent = message;
    const el = form.elements.namedItem(field);
    const target = el instanceof RadioNodeList ? (el[0] as HTMLElement | undefined) : (el as HTMLElement | null);
    if (target) {
      // Optional fields live in a closed <details>; open it so focus can land.
      const more = target.closest("details");
      if (more) more.open = true;
      target.setAttribute("aria-invalid", "true");
      target.focus();
    }
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    clearInvalid();
    const body = values();
    const checked = checkApplication(body);
    if (!checked.ok) return showError(checked.error.field, checked.error.message);

    busy = true;
    submit.disabled = true;
    submit.firstElementChild!.textContent = "Sending…";
    error.textContent = "";
    try {
      const token = await ensureWidget().token();
      const res = await fetch("/api/apply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...body, token }),
      });
      const out = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
      if (!res.ok) {
        if (out.field) return showError(out.field, out.error ?? "Please check this field.");
        throw new Error(out.error ?? "Something went wrong. Please try again.");
      }
      form.hidden = true;
      done.hidden = false;
      done.focus();
      try {
        sessionStorage.removeItem(XRAY_STORAGE_KEY);
      } catch {
        /* ignore */
      }
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : "Something went wrong. Please try again.";
    } finally {
      busy = false;
      submit.disabled = false;
      submit.firstElementChild!.textContent = "Send";
      widget?.reset();
    }
  });
}
