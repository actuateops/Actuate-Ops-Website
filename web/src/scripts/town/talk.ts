// The Talk to us form on /talk (components/town/talk/TalkForm.astro): checks
// the fields as the server would, sends them to POST /api/apply with a
// Turnstile token, and shows the confirmation. Based on scripts/apply.ts,
// without the X-ray attachment (that feature is gone).
// A message started elsewhere (the Try your AI OS demo links to
// /talk?task=…) goes into the task field, then ?task leaves the address.
import { APPLY_LIMITS, checkApplication } from "../../lib/apply.ts";
import { turnstile, type Widget } from "../turnstile.ts";

const root = document.querySelector<HTMLElement>("[data-apply]");

if (root) {
  const form = root.querySelector<HTMLFormElement>("[data-apply-form]")!;
  const error = root.querySelector<HTMLElement>("[data-apply-error]")!;
  const submit = root.querySelector<HTMLButtonElement>("[data-apply-submit]")!;
  const label = submit.querySelector<HTMLElement>("[data-label]") ?? submit;
  const done = root.querySelector<HTMLElement>("[data-apply-done]")!;
  const idle = submit.dataset.idle ?? label.textContent ?? "";
  const busyText = submit.dataset.busy ?? idle;
  let widget: Widget | null = null;
  let busy = false;
  const ensureWidget = () => (widget ??= turnstile(root.querySelector<HTMLElement>("[data-turnstile]")!, root.dataset.sitekey ?? "", "apply"));
  form.addEventListener("focusin", ensureWidget, { once: true });

  const params = new URLSearchParams(location.search);
  const started = params.get("task")?.trim();
  if (started) {
    const task = form.elements.namedItem("task") as HTMLTextAreaElement;
    if (!task.value.trim()) task.value = started.slice(0, APPLY_LIMITS.task);
    params.delete("task");
    const rest = params.toString();
    history.replaceState(history.state, "", `${location.pathname}${rest ? `?${rest}` : ""}${location.hash}`);
  }

  const clearInvalid = () => {
    for (const el of form.querySelectorAll("[aria-invalid]")) el.removeAttribute("aria-invalid");
  };
  form.addEventListener("input", () => {
    error.textContent = "";
    clearInvalid();
  });

  const values = () => {
    const f = new FormData(form);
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
      target.setAttribute("aria-errormessage", error.id || (error.id = "talk-error"));
      target.focus();
    }
  };

  const setBusy = (on: boolean) => {
    busy = on;
    submit.disabled = on;
    submit.toggleAttribute("data-busy-on", on);
    label.textContent = on ? busyText : idle;
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    clearInvalid();
    const body = values();
    const checked = checkApplication(body);
    if (!checked.ok) return showError(checked.error.field, checked.error.message);
    setBusy(true);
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
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : "Something went wrong. Please try again.";
    } finally {
      setBusy(false);
      widget?.reset();
    }
  });
}
