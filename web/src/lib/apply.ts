// The "Talk to us" form: fields, limits and validation. Shared by the form
// (for friendly messages before sending) and the Worker (which checks again
// and is the one that counts). Only name, email, business and the task are
// required; everything else helps but is optional.

import { checkXray, type Xray } from "./xray.ts";

export const TEAM_SIZES = ["1–10", "11–50", "51–200", "200+"] as const;
export const MODES = ["in-person", "remote", "either"] as const;

export const APPLY_LIMITS = { name: 80, email: 120, phone: 24, business: 100, city: 60, task: 1200, message: 800 };

export interface Application {
  name: string;
  email: string;
  phone: string;
  business: string;
  city: string;
  team: (typeof TEAM_SIZES)[number] | "";
  task: string;
  mode: (typeof MODES)[number] | "";
  message: string;
  xray: { text: string; xray: Xray } | null;
}

export interface FieldError {
  field: string;
  message: string;
}

const str = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim() : "");
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;
const PHONE = /^\+?[\d\s()-]{7,24}$/;

/** Returns the clean application, or the first problem found (with its field). */
export function checkApplication(body: unknown): { ok: true; value: Application } | { ok: false; error: FieldError } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const fail = (field: string, message: string) => ({ ok: false as const, error: { field, message } });

  const name = str(b.name);
  if (!name) return fail("name", "Please add your name.");
  if (name.length > APPLY_LIMITS.name) return fail("name", "That name is longer than we can store.");

  const email = str(b.email).toLowerCase();
  if (!EMAIL.test(email)) return fail("email", "Please add an email address we can reply to.");
  if (email.length > APPLY_LIMITS.email) return fail("email", "That email address is too long.");

  const phone = str(b.phone);
  if (phone && !PHONE.test(phone)) return fail("phone", "That phone number doesn't look right. Leave it empty if you prefer email.");

  const business = str(b.business);
  if (!business) return fail("business", "Please add your business name.");
  if (business.length > APPLY_LIMITS.business) return fail("business", "That business name is too long.");

  const task = str(b.task);
  if (task.length < 10) return fail("task", "Tell us a little about the task, even a sentence helps.");
  if (task.length > APPLY_LIMITS.task) return fail("task", `Please keep this under ${APPLY_LIMITS.task} characters.`);

  const city = str(b.city);
  if (city.length > APPLY_LIMITS.city) return fail("city", "That city name is too long.");

  const team = str(b.team);
  if (team && !(TEAM_SIZES as readonly string[]).includes(team)) return fail("team", "Please choose a team size from the list.");

  const mode = str(b.mode);
  if (mode && !(MODES as readonly string[]).includes(mode)) return fail("mode", "Please choose how you'd like to work from the list.");

  const message = str(b.message);
  if (message.length > APPLY_LIMITS.message) return fail("message", `Please keep this under ${APPLY_LIMITS.message} characters.`);

  if (b.consent !== true) return fail("consent", "Please agree to us keeping your details so we can reply.");

  // An attached X-ray is re-checked; anything that doesn't pass is dropped, not trusted.
  let xray: Application["xray"] = null;
  if (b.xray && typeof b.xray === "object") {
    const x = b.xray as Record<string, unknown>;
    const checked = checkXray(x.xray);
    const text = str(x.text).slice(0, 800);
    if (checked.ok && checked.xray && text) xray = { text, xray: checked.xray };
  }

  return {
    ok: true,
    value: {
      name,
      email,
      phone,
      business,
      city,
      team: team as Application["team"],
      task,
      mode: mode as Application["mode"],
      message,
      xray,
    },
  };
}
