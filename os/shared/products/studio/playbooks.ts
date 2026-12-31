// Service playbooks: what a new project of each service starts with, and
// the pure rules that turn one into records. The built-in playbooks live in
// playbooks/, one file per service; an edited copy saved in Settings (the
// "playbook" record, same shape) replaces the built-in one for its service.
//
// - playbookFor(service, saved?) picks the playbook to use.
// - planFromPlaybook(playbook, start) lists the stages, items, deliverables,
//   requests and access items to create, with dates, without writing anything.
// - validatePlaybook(p) checks a playbook (built-in or edited) and names the
//   field of each problem.
//
// Offsets are calendar days from the project's start (day 0 is its first
// day). An item that starts on day s and takes d days is due on day s + d - 1.
import { addDays } from "../../dates.ts";
import type { FieldError } from "../../schema.ts";
import { ACCESS_SYSTEMS, GROUP_COLOURS, PRIORITIES, SERVICES, type Service } from "./vocab.ts";
import { AEO } from "./playbooks/aeo.ts";
import { AI_OS } from "./playbooks/ai_os.ts";
import { BRANDING } from "./playbooks/branding.ts";
import { CONTENT } from "./playbooks/content.ts";
import { CRM } from "./playbooks/crm.ts";
import { DASHBOARDS } from "./playbooks/dashboards.ts";
import { GRAPHICS } from "./playbooks/graphics.ts";
import { HOSTING } from "./playbooks/hosting.ts";
import { INTEGRATIONS } from "./playbooks/integrations.ts";
import { LOCAL } from "./playbooks/local.ts";
import { MARKETING } from "./playbooks/marketing.ts";
import { MIGRATION } from "./playbooks/migration.ts";
import { MOBILE } from "./playbooks/mobile.ts";
import { OTHER } from "./playbooks/other.ts";
import { SECURITY } from "./playbooks/security.ts";
import { SEO } from "./playbooks/seo.ts";
import { STORE } from "./playbooks/store.ts";
import { SUPPORT } from "./playbooks/support.ts";
import { UIUX } from "./playbooks/uiux.ts";
import { WEBAPP } from "./playbooks/webapp.ts";
import { WEBSITE } from "./playbooks/website.ts";
import { BILLINGS, DELIVERABLE_KINDS, type Plan, type Playbook, type PlannedItem } from "./playbooks/types.ts";

export * from "./playbooks/types.ts";
export { steps } from "./playbooks/access.ts";

/** Limits for edited playbooks, so one can't plan a project years long or thousands of records. */
export const PLAYBOOK_LIMITS = {
  /** Every item ends, and every request is due, within this many days of the start. */
  days: 365,
  stages: 20,
  items_per_stage: 50,
  deliverables: 50,
  requests: 50,
  access: 30,
  name: 80,
  about: 500,
  title: 120,
  text: 2000,
} as const;

/**
 * Words that ask for a secret. Access is always given by adding our team
 * email (or our business) with a role, never by sharing a password or a code.
 */
export const SECRET_WORDS = /\bpass[-\s]?(?:words?|codes?|phrases?)\b|\b(?:log|sign)[-\s]?in\s+(?:details|credentials|info)\b|\bcredentials?\b|\bone[-\s]time\s+(?:codes?|passwords?|pins?)\b|\bOTPs?\b/i;

const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === "object") {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
};

/** One built-in playbook per service; the type makes sure no service is missing one. */
const BUILT_IN: Record<Service, Playbook> = {
  website: WEBSITE,
  store: STORE,
  webapp: WEBAPP,
  mobile: MOBILE,
  crm: CRM,
  seo: SEO,
  aeo: AEO,
  marketing: MARKETING,
  content: CONTENT,
  local: LOCAL,
  branding: BRANDING,
  uiux: UIUX,
  graphics: GRAPHICS,
  dashboards: DASHBOARDS,
  integrations: INTEGRATIONS,
  migration: MIGRATION,
  hosting: HOSTING,
  security: SECURITY,
  support: SUPPORT,
  ai_os: AI_OS,
  other: OTHER,
};
/** The built-in playbooks, one per service, in the order of SERVICES. Read-only: playbookFor gives a copy to change. */
export const PLAYBOOKS: readonly Playbook[] = deepFreeze(SERVICES.map((s) => BUILT_IN[s.value]));

/**
 * The playbook to use for a service: a saved (edited) one when given for
 * this service, otherwise the built-in one. `saved` may be one playbook or
 * the list of every saved one; saved playbooks for other services are
 * ignored. Always returns a copy, safe to change.
 */
export function playbookFor(service: Service, saved?: Playbook | Playbook[] | null): Playbook {
  const list = saved == null ? [] : Array.isArray(saved) ? saved : [saved];
  const own = list.find((p) => p != null && p.service === service);
  const built = PLAYBOOKS.find((p) => p.service === service);
  const chosen = own ?? built;
  if (!chosen) throw new Error(`There's no playbook for the service "${service}".`);
  return structuredClone(chosen);
}

/** Thrown by planFromPlaybook when the playbook or the start date isn't valid. */
export class PlaybookError extends Error {
  readonly errors: FieldError[];
  constructor(errors: FieldError[]) {
    super(errors.map((e) => `${e.field}: ${e.message}`).join(" "));
    this.name = "PlaybookError";
    this.errors = errors;
  }
}

/** A real calendar date written YYYY-MM-DD. */
export function isDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/**
 * What to create for a new project from a playbook, starting on `start`
 * (YYYY-MM-DD). Pure: it reads the playbook and writes nothing. Throws a
 * PlaybookError when the playbook or the date isn't valid.
 */
export function planFromPlaybook(playbook: Playbook, start: string): Plan {
  const errors = validatePlaybook(playbook);
  if (!isDate(start)) errors.unshift({ field: "start", message: "Choose a start date (YYYY-MM-DD)." });
  if (errors.length) throw new PlaybookError(errors);

  const day = (offset: number) => addDays(start, offset);
  const stages = playbook.stages.map((s, order) => ({ name: s.name.trim(), colour: s.colour, order, client_visible: true }));
  const items: PlannedItem[] = [];
  const itemIndex = new Map<string, number>();
  playbook.stages.forEach((s, stage) => {
    s.items.forEach((it, order) => {
      itemIndex.set(`${key(s.name)}\u0000${key(it.title)}`, items.length);
      items.push({
        stage,
        order,
        title: it.title.trim(),
        status: "not_started",
        priority: it.priority,
        start: day(it.start),
        due: day(it.start + it.days - 1),
        show_client: it.show_client,
        description: (it.description ?? "").trim(),
      });
    });
  });
  const stageIndex = new Map(playbook.stages.map((s, i) => [key(s.name), i]));
  return {
    service: playbook.service,
    billing: playbook.billing,
    playbook: playbook.name.trim(),
    start,
    end: items.reduce((last, it) => (it.due > last ? it.due : last), start),
    stages,
    items,
    deliverables: playbook.deliverables.map((d) => ({
      title: d.title.trim(),
      kind: d.kind,
      description: (d.description ?? "").trim(),
      state: "draft" as const,
      stage: stageIndex.get(key(d.stage))!,
      item: d.item ? (itemIndex.get(`${key(d.stage)}\u0000${key(d.item)}`) ?? null) : null,
    })),
    requests: playbook.requests.map((r) => ({ title: r.title.trim(), details: r.details.trim(), due: day(r.due), status: "open" as const })),
    access: playbook.access.map((a) => ({ system: a.system, what: a.what.trim(), how: a.how.trim(), status: "needed" as const })),
  };
}

// ---------- Validation ----------

const key = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const valuesOf = (list: readonly { value: string }[]): readonly string[] => list.map((o) => o.value);
const SERVICE_VALUES = valuesOf(SERVICES);
const BILLING_VALUES = valuesOf(BILLINGS);
const PRIORITY_VALUES = valuesOf(PRIORITIES);
const SYSTEM_VALUES = valuesOf(ACCESS_SYSTEMS);
const KIND_VALUES = valuesOf(DELIVERABLE_KINDS);
const COLOUR_VALUES: readonly string[] = GROUP_COLOURS;
const NO_SECRETS = "Don't ask for a password or a code. Ask the client to add our team email as a user with a role, or to give read-only access.";

/**
 * Every problem with a playbook, each with the field it's in
 * ("stages[1].items[0].days"). An empty list means it's valid. Takes
 * anything, so it can check an edited playbook straight from a request.
 */
export function validatePlaybook(p: unknown): FieldError[] {
  const errors: FieldError[] = [];
  const add = (field: string, message: string) => {
    errors.push({ field, message });
  };
  if (!isObj(p)) {
    add("playbook", "Send the playbook as an object.");
    return errors;
  }
  const L = PLAYBOOK_LIMITS;

  /** Text: needed unless optional, not too long, and never asking for a secret. */
  const text = (v: unknown, field: string, label: string, max: number, optional = false) => {
    if (v == null || (typeof v === "string" && !v.trim())) {
      if (!optional) add(field, `${label} is needed.`);
    } else if (typeof v !== "string") {
      add(field, `${label} must be text.`);
    } else if (v.length > max) {
      add(field, `${label} is too long (${max} characters at most).`);
    } else if (SECRET_WORDS.test(v)) {
      add(field, NO_SECRETS);
    }
  };
  const choice = (v: unknown, field: string, allowed: readonly string[], message: string) => {
    if (typeof v !== "string" || !allowed.includes(v)) add(field, message);
  };
  /** A whole number of days from `min` to the limit. True when it's good. */
  const dayCount = (v: unknown, field: string, label: string, min: number): boolean => {
    if (typeof v !== "number" || !Number.isInteger(v)) add(field, `${label} must be a whole number of days.`);
    else if (v < min) add(field, `${label} must be ${min} or more.`);
    else if (v > L.days) add(field, `${label} must be within ${L.days} days of the start.`);
    else return true;
    return false;
  };
  /** A list of at most `max` entries; `empty` is the message when it may not be empty. */
  const list = (v: unknown, field: string, noun: string, max: number, empty?: string): unknown[] => {
    if (!Array.isArray(v)) {
      add(field, `The ${noun} must be a list.`);
      return [];
    }
    if (empty && v.length === 0) add(field, empty);
    if (v.length > max) add(field, `There can be ${max} ${noun} at most.`);
    return v.slice(0, max);
  };
  /** Adds a "there's already one" error when `name` was seen before. */
  const unique = (field: string, name: unknown, seen: Set<string>, message: string) => {
    if (typeof name !== "string" || !name.trim()) return;
    if (seen.has(key(name))) add(field, message);
    seen.add(key(name));
  };

  choice(p.service, "service", SERVICE_VALUES, "Choose a service from the list.");
  text(p.name, "name", "A name", L.name);
  text(p.about, "about", "A line about the playbook", L.about);
  choice(p.billing, "billing", BILLING_VALUES, "Choose one-time or monthly billing.");

  // Stages and their items. Stage names are unique, and so are item titles within a stage.
  const stageItems = new Map<string, Set<string>>();
  list(p.stages, "stages", "stages", L.stages, "Add at least one stage.").forEach((s, i) => {
    const at = `stages[${i}]`;
    if (!isObj(s)) return add(at, "Each stage must be an object.");
    text(s.name, `${at}.name`, "A stage name", L.title);
    let titles: Set<string> | undefined;
    if (typeof s.name === "string" && s.name.trim()) {
      if (stageItems.has(key(s.name))) add(`${at}.name`, `There's already a stage called "${s.name.trim()}".`);
      else stageItems.set(key(s.name), (titles = new Set()));
    }
    choice(s.colour, `${at}.colour`, COLOUR_VALUES, "Choose a colour from the list.");
    const seen = new Set<string>();
    list(s.items, `${at}.items`, "items in a stage", L.items_per_stage, "Add at least one item to this stage.").forEach((it, j) => {
      const iat = `${at}.items[${j}]`;
      if (!isObj(it)) return add(iat, "Each item must be an object.");
      text(it.title, `${iat}.title`, "A title", L.title);
      unique(`${iat}.title`, it.title, seen, "This stage already has an item with this title.");
      if (typeof it.title === "string" && it.title.trim()) titles?.add(key(it.title));
      const okStart = dayCount(it.start, `${iat}.start`, "The start", 0);
      const okDays = dayCount(it.days, `${iat}.days`, "The length", 1);
      if (okStart && okDays && (it.start as number) + (it.days as number) > L.days) add(`${iat}.days`, `The item must end within ${L.days} days of the start.`);
      if (typeof it.show_client !== "boolean") add(`${iat}.show_client`, "Say whether the client sees this item (true or false).");
      choice(it.priority, `${iat}.priority`, PRIORITY_VALUES, "Choose a priority from the list.");
      text(it.description, `${iat}.description`, "The description", L.text, true);
    });
  });

  const deliverableTitles = new Set<string>();
  list(p.deliverables, "deliverables", "deliverables", L.deliverables).forEach((d, i) => {
    const at = `deliverables[${i}]`;
    if (!isObj(d)) return add(at, "Each deliverable must be an object.");
    text(d.title, `${at}.title`, "A title", L.title);
    unique(`${at}.title`, d.title, deliverableTitles, "There's already a deliverable with this title.");
    choice(d.kind, `${at}.kind`, KIND_VALUES, "Choose design, copy, document, video or other.");
    const items = typeof d.stage === "string" ? stageItems.get(key(d.stage)) : undefined;
    if (!items) add(`${at}.stage`, "Choose one of this playbook's stages.");
    if (d.item != null && d.item !== "") {
      if (typeof d.item !== "string") add(`${at}.item`, "Name the item by its title.");
      else if (items && !items.has(key(d.item))) add(`${at}.item`, "Choose an item from the same stage, or leave it empty.");
    }
    text(d.description, `${at}.description`, "The description", L.text, true);
  });

  const requestTitles = new Set<string>();
  list(p.requests, "requests", "requests", L.requests).forEach((r, i) => {
    const at = `requests[${i}]`;
    if (!isObj(r)) return add(at, "Each request must be an object.");
    text(r.title, `${at}.title`, "A title", L.title);
    unique(`${at}.title`, r.title, requestTitles, "There's already a request with this title.");
    text(r.details, `${at}.details`, "The details", L.text);
    dayCount(r.due, `${at}.due`, "The due day", 0);
  });

  const accessSeen = new Set<string>();
  list(p.access, "access", "access items", L.access).forEach((a, i) => {
    const at = `access[${i}]`;
    if (!isObj(a)) return add(at, "Each access item must be an object.");
    choice(a.system, `${at}.system`, SYSTEM_VALUES, "Choose a system from the list.");
    text(a.what, `${at}.what`, "What access we need", L.title * 2);
    text(a.how, `${at}.how`, "The steps for giving access", L.text);
    if (typeof a.system === "string" && typeof a.what === "string") unique(`${at}.what`, `${a.system}\u0000${a.what}`, accessSeen, "This access is already in the list.");
  });
  return errors;
}
