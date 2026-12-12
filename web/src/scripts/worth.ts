// "What's it worth?" (components/Worth.astro). Recomputes the estimate as the
// visitor types or picks a task, redraws the working-day squares, and keeps
// both ways of sending it up to date:
// - "Send these numbers" fills the "Talk to us" form when it's on the same
//   page, and otherwise opens the home page's form with them (?task=);
// - "WhatsApp them" opens WhatsApp with them as the first message.

import { whatsappHref } from "../data/site.ts";
import { WORTH_LIMITS, clampTo, describe, fieldWidth, groupDigits, parseWhole, readInput, type DayCells, type WorthPreset } from "../lib/worth.ts";

type Field = keyof typeof WORTH_LIMITS;

const root = document.querySelector<HTMLElement>("[data-worth]");

if (root) {
  const presets = JSON.parse(root.dataset.presets ?? "[]") as WorthPreset[];
  const singular = root.dataset.singular || undefined;
  let task = presets[0]!;

  const field = (name: Field) => root.querySelector<HTMLInputElement>(`[data-worth-input="${name}"]`)!;
  const inputs: Record<Field, HTMLInputElement> = { volume: field("volume"), minutes: field("minutes"), salary: field("salary") };
  const out = (name: string) => root.querySelector<HTMLElement>(`[data-out="${name}"]`)!;
  const unit = root.querySelector<HTMLElement>("[data-worth-unit]")!;
  const volumeLabel = root.querySelector<HTMLElement>("[data-worth-volume-label]")!;
  const send = root.querySelector<HTMLAnchorElement>("[data-worth-send]")!;
  const whatsapp = root.querySelector<HTMLAnchorElement>("[data-worth-wa]")!;
  // Wherever the page's "Talk to us" form lives (the static link says, e.g.
  // "/#talk" or "/talk"), the calculator's numbers ride along as ?task=.
  const sendTarget = new URL(send.getAttribute("href") ?? "/#talk", location.href);
  const withTask = (summary: string) => {
    const url = new URL(sendTarget);
    url.searchParams.set("task", summary);
    return `${url.pathname}${url.search}${url.hash}`;
  };
  const days = out("days");
  const more = out("more");
  const live = out("live");

  // Each number is only as wide as what's typed in it.
  const fit = (el: HTMLInputElement) => {
    el.style.width = fieldWidth(el.value);
  };

  const drawDays = ({ total, back, maybe, more: rest }: DayCells) => {
    while (days.children.length < total) days.append(document.createElement("li"));
    while (days.children.length > total) days.lastElementChild!.remove();
    [...days.children].forEach((li, i) => {
      li.className = i < back ? "d-back" : i < back + maybe ? "d-maybe" : "d-stay";
    });
    more.hidden = rest === 0;
    more.textContent = `+${groupDigits(rest)} more days`;
  };

  let spokenTimer = 0;
  const announce = (text: string) => {
    window.clearTimeout(spokenTimer);
    spokenTimer = window.setTimeout(() => (live.textContent = text), 800);
  };

  const current = () => readInput({ volume: inputs.volume.value, minutes: inputs.minutes.value, salary: inputs.salary.value });

  const render = (speak = true) => {
    const input = current();
    root.classList.toggle("is-incomplete", !input);
    if (!input) {
      for (const name of ["hours", "back"]) out(name).textContent = "–";
      out("today").textContent = "Add all three numbers to see the estimate.";
      out("worth").textContent = "";
      return;
    }
    const v = describe(task, input, singular);
    out("hours").textContent = v.hours;
    out("today").textContent = v.today;
    out("back").textContent = v.back;
    out("worth").textContent = v.worth;
    out("stays").textContent = task.stays;
    drawDays(v.cells);
    send.href = withTask(v.summary);
    whatsapp.href = whatsappHref(v.whatsapp);
    if (speak) announce(v.spoken);
  };

  // A click anywhere on the underlined number (the ₹ included) lands in it.
  for (const wrap of root.querySelectorAll<HTMLElement>(".worth-field")) {
    wrap.addEventListener("mousedown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      wrap.querySelector("input")?.focus();
    });
  }

  for (const [name, el] of Object.entries(inputs) as [Field, HTMLInputElement][]) {
    fit(el);
    el.addEventListener("input", () => {
      fit(el);
      render();
    });
    // On leaving a number, keep it inside its limits and group its digits.
    el.addEventListener("change", () => {
      const n = parseWhole(el.value);
      if (n !== null) el.value = groupDigits(clampTo(n, WORTH_LIMITS[name]));
      fit(el);
      render();
    });
  }

  for (const radio of root.querySelectorAll<HTMLInputElement>("[data-worth-preset]")) {
    radio.addEventListener("change", () => {
      task = presets.find((p) => p.id === radio.value) ?? task;
      inputs.volume.value = groupDigits(task.volume);
      inputs.minutes.value = String(task.minutes);
      inputs.salary.value = groupDigits(task.salary);
      unit.textContent = task.unit;
      volumeLabel.textContent = `${task.unit.charAt(0).toUpperCase()}${task.unit.slice(1)} a month`;
      for (const el of Object.values(inputs)) fit(el);
      render();
    });
  }

  // On a page with the "Talk to us" form, fill it here instead of reloading.
  send.addEventListener("click", (e) => {
    const form = document.querySelector<HTMLFormElement>("[data-apply-form]");
    const message = form?.querySelector<HTMLTextAreaElement>('textarea[name="task"]');
    const input = current();
    if (!form || form.hidden || !message || !input) return;
    e.preventDefault();
    const text = describe(task, input, singular).summary;
    const typed = message.value.trim();
    if (!typed || message.dataset.filledBy === "worth") {
      message.value = text;
      message.dataset.filledBy = "worth";
    } else if (!typed.includes(text)) {
      message.value = `${typed}\n\n${text}`;
    }
    document.getElementById("talk")?.scrollIntoView();
    // Start them on the first required field still empty.
    const empty = [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[required]:not([type='checkbox']), textarea[required]")].find(
      (el) => !el.value.trim(),
    );
    (empty ?? message).focus({ preventScroll: true });
  });

  // Typing in the message by hand makes it theirs: the calculator won't overwrite it.
  document.querySelector<HTMLTextAreaElement>('[data-apply-form] textarea[name="task"]')?.addEventListener("input", (e) => {
    delete (e.currentTarget as HTMLTextAreaElement).dataset.filledBy;
  });

  render(false);
}
