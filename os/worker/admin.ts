// Settings, the team, set-up, the audit log and the demo's tools. Admins
// only (the owner or a partner), except reading the team list.

import { Hono } from "hono";
import { AI_MODES, AI_WORKFLOWS, type AiMode, type Brand, type Business, type UserRow } from "../shared/api.ts";
import { checkGstin } from "../shared/gst.ts";
import { isValidVpa } from "../shared/upi.ts";
import { normalisePhone } from "../shared/schema.ts";
import { TEMPLATES } from "../shared/templates.ts";
import { DEFAULT_LEDGERS, type TallyLedgers } from "../shared/tally.ts";
import { WEEKDAYS } from "../shared/dates.ts";
import { audit, getSetting, setSetting } from "./db.ts";
import { isDemo, me, needAdmin, product, type AppEnv } from "./context.ts";
import { bad, body, HttpError, nowIso, uid } from "./http.ts";
import { brandOf, businessOf, defaultBrand, DEFAULT_BUSINESS } from "./settings.ts";
import { clinicSettings, DEFAULT_CLINIC, type ClinicSettings } from "./dental.ts";
import { DEFAULT_EVENTS, type EventsSettings } from "./events.ts";
import { JOBS, runJobs } from "./jobs.ts";
import { resetDemo } from "./seed/index.ts";
import { aiLive } from "./ai.ts";
import { waConnected } from "./messaging.ts";
import { cleanSite, defaultSite, siteOf } from "./site.ts";
import type { Env } from "./env.ts";

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;
const text = (v: unknown, max: number, label: string, required = false): string => {
  const s = typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim() : "";
  if (required && !s) throw bad(`${label} is needed.`);
  if (s.length > max) throw bad(`${label} is too long (${max} characters at most).`);
  return s;
};
const url = (v: unknown, label: string) => {
  const s = text(v, 300, label);
  if (s && !/^https:\/\/[^\s]+$/.test(s)) throw bad(`${label} must be a full link starting with https://`);
  return s;
};

/** Each setting's checks: what comes in is cleaned, or refused with a reason. */
const VALIDATE: Record<string, (env: Env, v: Record<string, unknown>) => Promise<unknown> | unknown> = {
  brand: async (env, v) => {
    const cur = await brandOf(env);
    const colour = typeof v.colour === "string" ? v.colour.toLowerCase() : cur.colour;
    if (!/^#[0-9a-f]{6}$/.test(colour)) throw bad("The colour must look like #0f766e.");
    const out: Brand = {
      name: text(v.name ?? cur.name, 80, "The name", true),
      short: text(v.short ?? cur.short, 30, "The short name", true),
      colour,
      logo: v.logo === null ? null : typeof v.logo === "string" && /^f_[a-z0-9]+$/i.test(v.logo) ? v.logo : cur.logo,
      tagline: text(v.tagline ?? cur.tagline, 120, "The tagline"),
      powered: v.powered === undefined ? cur.powered : v.powered === true,
    };
    return out;
  },
  business: async (env, v) => {
    const cur = await businessOf(env);
    const pick = (k: keyof Business) => (k in v ? v[k] : cur[k]);
    const phone = text(pick("phone"), 30, "The phone number");
    const gstin = text(pick("gstin"), 15, "The GSTIN").toUpperCase();
    const upi = text(pick("upi"), 100, "The UPI ID");
    const email = text(pick("email"), 120, "The email").toLowerCase();
    if (phone && normalisePhone(phone) === null) throw bad("The phone number doesn't look right.");
    if (gstin && !checkGstin(gstin).ok) throw bad(`The GSTIN isn't valid: ${checkGstin(gstin).problem}`);
    if (upi && !isValidVpa(upi)) throw bad("The UPI ID should look like name@bank.");
    if (email && !EMAIL.test(email)) throw bad("The email doesn't look right.");
    const out: Business = {
      legal_name: text(pick("legal_name"), 160, "The legal name"),
      phone: phone ? (normalisePhone(phone) ?? phone) : "",
      email,
      address: text(pick("address"), 300, "The address"),
      city: text(pick("city"), 80, "The city"),
      gstin,
      upi,
      website: url(pick("website"), "The website"),
      review_link: url(pick("review_link"), "The review link"),
    };
    return out;
  },
  modules: (env, v) => {
    const p = product(env);
    const on = Array.isArray(v.on) ? v.on.filter((m): m is string => typeof m === "string") : null;
    if (!on) throw bad("Send the list of modules to keep on.");
    return p.modules.filter((m) => m.core || on.includes(m.id)).map((m) => m.id);
  },
  ai: (env, v) => {
    const flows = AI_WORKFLOWS[product(env).id];
    const modes = (v.modes ?? {}) as Record<string, unknown>;
    const out: Record<string, AiMode> = {};
    for (const f of flows) {
      const m = modes[f.id];
      if (m === undefined) continue;
      if (!AI_MODES.some((x) => x.value === m)) throw bad(`Choose a mode for ${f.label.toLowerCase()}.`);
      out[f.id] = m as AiMode;
    }
    return { modes: out };
  },
  templates: (env, v) => {
    const defs = TEMPLATES[product(env).id] ?? [];
    const out: Record<string, Record<string, string>> = {};
    for (const [key, langs] of Object.entries(v)) {
      const def = defs.find((t) => t.key === key);
      if (!def || !langs || typeof langs !== "object") continue;
      const clean: Record<string, string> = {};
      for (const [lang, s] of Object.entries(langs as Record<string, unknown>)) {
        if (!/^[a-z]{2}$/.test(lang)) continue;
        const t = text(s, 1000, `The "${def.label}" message`);
        if (t) clean[lang] = t;
      }
      if (Object.keys(clean).length) out[key] = clean;
    }
    return out;
  },
  clinic: async (env, v) => {
    if (product(env).id !== "dental") throw new HttpError(404, "Not found.");
    const cur = await clinicSettings(env);
    const hours = (v.hours ?? cur.hours) as Record<string, unknown>;
    const clean: ClinicSettings["hours"] = {};
    for (const d of WEEKDAYS) {
      const ranges = Array.isArray(hours[d]) ? (hours[d] as unknown[]) : [];
      clean[d] = ranges.slice(0, 3).map((r) => {
        const [a, b] = Array.isArray(r) ? r : [];
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(a)) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(b)) || String(a) >= String(b)) throw bad(`The hours for ${d} aren't valid: each session needs a start before its end.`);
        return [String(a), String(b)] as [string, string];
      });
    }
    const step = Number(v.step ?? cur.step);
    if (![5, 10, 15, 20, 30].includes(step)) throw bad("Slots must be 5, 10, 15, 20 or 30 minutes apart.");
    const flag = (k: keyof ClinicSettings) => (k in v ? v[k] === true : (cur[k] as boolean));
    return { ...DEFAULT_CLINIC, hours: clean, step, reminders: flag("reminders"), recall: flag("recall"), review: flag("review"), online: Array.isArray(v.online) ? v.online.filter((x): x is string => typeof x === "string").slice(0, 50) : cur.online };
  },
  firm: (env, v) => {
    if (product(env).id !== "ca") throw new HttpError(404, "Not found.");
    return { signoff: v.signoff !== false };
  },
  tally: (env, v) => {
    if (product(env).id !== "ca") throw new HttpError(404, "Not found.");
    const out = { ...DEFAULT_LEDGERS };
    for (const k of Object.keys(DEFAULT_LEDGERS) as (keyof TallyLedgers)[]) if (typeof v[k] === "string" && v[k]) out[k] = text(v[k], 80, "A ledger name");
    return out;
  },
  events: (env, v) => {
    if (product(env).id !== "events") throw new HttpError(404, "Not found.");
    const list = Array.isArray(v.milestones) ? v.milestones : [];
    const milestones = list.slice(0, 6).map((m) => {
      const o = (m ?? {}) as Record<string, unknown>;
      const pct = Math.round(Number(o.pct));
      if (!(pct > 0 && pct <= 100)) throw bad("Each milestone needs a share between 1% and 100%.");
      const before = o.before === null || o.before === "" || o.before === undefined ? null : Math.round(Number(o.before));
      if (before !== null && !(before >= 0 && before <= 365)) throw bad("Days before the event must be between 0 and 365.");
      return { label: text(o.label, 60, "A milestone's name", true), pct, before };
    });
    if (milestones.length && milestones.reduce((s, m) => s + m.pct, 0) !== 100) throw bad("The milestones must add up to 100%.");
    const out: EventsSettings = { milestones: milestones.length ? milestones : DEFAULT_EVENTS.milestones, sac: text(v.sac ?? DEFAULT_EVENTS.sac, 8, "The SAC code") || DEFAULT_EVENTS.sac };
    return out;
  },
  /** The public website's content (worker/site.ts says what each field is). */
  site: (env, v) => cleanSite(env, v),
};

export const admin = new Hono<AppEnv>();

admin.get("/settings", async (c) => {
  needAdmin(c);
  const env = c.env;
  const p = product(env);
  const [brand, business, modules, ai, templates, clinic, firm, tally, events, runs, site] = await Promise.all([
    brandOf(env),
    businessOf(env),
    getSetting<string[] | null>(env.DB, "modules", null),
    getSetting<{ modes: Record<string, AiMode> }>(env.DB, "ai", { modes: {} }),
    getSetting<Record<string, Record<string, string>>>(env.DB, "templates", {}),
    p.id === "dental" ? clinicSettings(env) : null,
    p.id === "ca" ? getSetting(env.DB, "firm", { signoff: true }) : null,
    p.id === "ca" ? getSetting<TallyLedgers>(env.DB, "tally", DEFAULT_LEDGERS) : null,
    p.id === "events" ? getSetting<EventsSettings>(env.DB, "events", DEFAULT_EVENTS) : null,
    env.DB.prepare("SELECT task, provider, COUNT(*) AS n, AVG(ms) AS ms, SUM(ok) AS ok FROM ai_runs WHERE at >= ? GROUP BY task, provider").bind(new Date(Date.now() - 30 * 86_400_000).toISOString()).all<{ task: string; provider: string; n: number; ms: number; ok: number }>(),
    siteOf(env),
  ]);
  return c.json({
    brand,
    business,
    modules,
    ai: { modes: ai.modes, workflows: AI_WORKFLOWS[p.id], live: aiLive(env), runs: runs.results },
    templates: { overrides: templates, defs: TEMPLATES[p.id] ?? [] },
    clinic,
    firm,
    tally,
    events,
    site,
    jobs: JOBS[p.id] ?? [],
    whatsapp: { connected: waConnected(env), simulated: !waConnected(env) },
    links: !!env.LINK_SECRET && env.LINK_SECRET.length >= 16,
    email: !!env.MAIL && !!env.MAIL_FROM,
    defaults: { brand: defaultBrand(env), business: DEFAULT_BUSINESS, site: defaultSite(env, brand, business) },
  });
});

admin.put("/settings/:key", async (c) => {
  const u = needAdmin(c);
  const key = c.req.param("key");
  const validate = VALIDATE[key];
  if (!validate) throw new HttpError(404, "There's no such setting.");
  // The website's content (FAQs, notes, past events) can run longer than the other settings.
  const value = await validate(c.env, await body(c.req.raw, key === "site" ? 200_000 : 100_000));
  await setSetting(c.env.DB, key, value);
  await audit(c.env.DB, u.id, "settings", null, key, `Changed ${key}`);
  return c.json({ ok: true, value });
});

/** The set-up wizard's last step. */
admin.post("/setup", async (c) => {
  const u = needAdmin(c);
  const b = await body<{ brand?: Record<string, unknown>; business?: Record<string, unknown>; me?: { name?: unknown }; done?: boolean }>(c.req.raw, 100_000);
  if (b.brand) await setSetting(c.env.DB, "brand", await VALIDATE.brand!(c.env, b.brand));
  if (b.business) await setSetting(c.env.DB, "business", await VALIDATE.business!(c.env, b.business));
  // The owner's own name: until now it's the start of their email address.
  if (b.me) {
    const name = String(b.me.name ?? "").trim().replace(/\s+/g, " ");
    if (!name || name.length > 80) throw bad("Give your name as your team will see it, in up to 80 characters.", "me_name");
    await c.env.DB.prepare("UPDATE users SET name = ? WHERE id = ?").bind(name, u.id).run();
  }
  if (b.done) {
    await setSetting(c.env.DB, "setup", { done: true, at: nowIso(), by: u.id });
    await audit(c.env.DB, u.id, "setup", null, null, "Finished set-up");
  }
  return c.json({ ok: true });
});

// ---------- Team ----------

admin.get("/team", async (c) => {
  me(c);
  const rows = await c.env.DB.prepare("SELECT id, email, name, role, status, phone, link_id, last_login_at FROM users ORDER BY status = 'disabled', name").all<UserRow>();
  return c.json({ users: rows.results, roles: product(c.env).roles });
});

const roleOk = (env: Env, role: unknown) => typeof role === "string" && product(env).roles.some((r) => r.id === role);

admin.post("/team", async (c) => {
  const u = needAdmin(c);
  const b = await body<{ email?: string; name?: string; role?: string; phone?: string; link_id?: string }>(c.req.raw, 4000);
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) throw bad("Enter their email address.");
  const name = text(b.name, 80, "Their name", true);
  if (!roleOk(c.env, b.role)) throw bad("Choose their role.");
  const exists = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
  if (exists) throw new HttpError(409, "Someone with that email is already on the team.");
  const id = uid("u_");
  await c.env.DB.prepare("INSERT INTO users (id, email, name, role, status, phone, link_id, created_at) VALUES (?, ?, ?, ?, 'invited', ?, ?, ?)")
    .bind(id, email, name, b.role, normalisePhone(String(b.phone ?? "")) ?? "", b.link_id || null, nowIso())
    .run();
  await audit(c.env.DB, u.id, "team", "user", id, `Added ${name} as ${b.role}`);
  return c.json({ id }, 201);
});

admin.patch("/team/:id", async (c) => {
  const u = needAdmin(c);
  const id = c.req.param("id");
  const cur = await c.env.DB.prepare("SELECT id, name, role, status, phone, link_id FROM users WHERE id = ?").bind(id).first<UserRow>();
  if (!cur) throw new HttpError(404, "That person isn't on the team.");
  const b = await body<{ name?: string; role?: string; status?: string; phone?: string; link_id?: string | null }>(c.req.raw, 4000);
  const role = b.role ?? cur.role;
  const status = b.status ?? cur.status;
  if (!roleOk(c.env, role)) throw bad("Choose their role.");
  if (!["active", "invited", "disabled"].includes(status)) throw bad("That status isn't valid.");
  const p = product(c.env);
  const isAdminRole = (r: string) => p.roles.find((x) => x.id === r)?.admin === true;
  if (isAdminRole(cur.role) && (!isAdminRole(role) || status === "disabled")) {
    const admins = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE status = 'active' AND role IN (${p.roles.filter((r) => r.admin).map(() => "?").join(",")})`).bind(...p.roles.filter((r) => r.admin).map((r) => r.id)).first<{ n: number }>();
    if ((admins?.n ?? 0) <= 1) throw new HttpError(409, "Keep at least one admin, or nobody can change settings.");
  }
  await c.env.DB.prepare("UPDATE users SET name = ?, role = ?, status = ?, phone = ?, link_id = ? WHERE id = ?")
    .bind(b.name !== undefined ? text(b.name, 80, "Their name", true) : cur.name, role, status, b.phone !== undefined ? (normalisePhone(b.phone) ?? "") : cur.phone, b.link_id !== undefined ? b.link_id || null : cur.link_id, id)
    .run();
  if (status === "disabled") await c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id).run();
  await audit(c.env.DB, u.id, "team", "user", id, `Changed ${cur.name}`);
  return c.json({ ok: true });
});

// ---------- History ----------

admin.get("/audit", async (c) => {
  const entity = c.req.query("entity");
  const id = c.req.query("id");
  if (entity && id) {
    me(c);
    const rows = await c.env.DB.prepare("SELECT a.id, a.at, a.action, a.summary, u.name AS who FROM audit a LEFT JOIN users u ON u.id = a.user_id WHERE a.entity = ? AND a.entity_id = ? ORDER BY a.at DESC LIMIT 100").bind(entity, id).all();
    return c.json({ items: rows.results });
  }
  needAdmin(c);
  const rows = await c.env.DB.prepare("SELECT a.id, a.at, a.action, a.entity, a.entity_id, a.summary, u.name AS who FROM audit a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.at DESC LIMIT 300").all();
  return c.json({ items: rows.results });
});

// ---------- Scheduled work and the demo ----------

/** Runs one scheduled job now, e.g. "send tomorrow's reminders". */
admin.post("/jobs/run", async (c) => {
  needAdmin(c);
  const { job } = await body<{ job?: string }>(c.req.raw, 500);
  if (!JOBS[product(c.env).id]?.some((j) => j.id === job)) throw bad("Choose a job.");
  return c.json({ result: await runJobs(c.env, [job!]) });
});

admin.post("/demo/reset", async (c) => {
  needAdmin(c);
  if (!isDemo(c.env)) throw new HttpError(404, "Not available.");
  const { brand } = await body<{ brand?: boolean }>(c.req.raw, 500);
  await resetDemo(c.env, { keepBrand: brand !== true });
  return c.json({ ok: true });
});
