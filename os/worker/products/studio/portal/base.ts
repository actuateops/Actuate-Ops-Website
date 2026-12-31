// The portal's own routes, under /api/public/studio/portal/ (plain routes:
// each handler starts with portalSession(c), or is a way in):
//   POST /enter { token }  the link from the team becomes this device's sign-in
//   POST /link { email }   "Email me a new link": the same answer for any address
//   POST /leave            signs this device out
//   GET  /me               the contact, their company, the agency's brand, the team on their work
//   GET  /home             "Needs you" (from every feature), project cards, recent updates
//   GET  /projects         the client's projects
//   GET  /projects/:id     one project: visible stages and the steps shown to the client
// Everything is filtered by the session's client; any other client's id is a 404.
import { Hono } from "hono";
import type { Rec } from "../../../../shared/schema.ts";
import { addDays } from "../../../../shared/dates.ts";
import { getRec } from "../../../db.ts";
import { isDemo, todayOf, type AppEnv } from "../../../context.ts";
import type { Env } from "../../../env.ts";
import { bad, body, HttpError } from "../../../http.ts";
import { clientIp, rateLimit } from "../../../guards.ts";
import { brandOf, businessOf, modulesOf } from "../../../settings.ts";
import { contactsOf, itemsOf, projectsOf, stagesOf, type Client, type Contact, type Project } from "../core.ts";
import type { HomeUpdate, NeedsYouItem, StudioFeature } from "../kit.ts";
import { notify } from "../notify.ts";
import { endPortalSession, LINK_DAYS, noPreview, portalAudit, portalJson, portalLink, portalRefusal, portalSession, readPortalToken, SESSION_DAYS, startPortalSession, touch, type PortalSession } from "./session.ts";
import { boardNeeds, boardUpdates, clientView, contactView, needView, personView, projectCard, projectDetail, updateView, type Board } from "./views.ts";
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;
/** The team's names by user id (names only: never emails or phones). */
async function teamNames(env: Env): Promise<Map<string, string>> {
  const rows = await env.DB.prepare("SELECT id, name FROM users").all<{ id: string; name: string }>();
  return new Map(rows.results.map((r) => [r.id, r.name]));
}
/** The client's projects the portal shows (not cancelled ones), each with what the client may see of its board. */
export async function boardsOf(env: Env, s: PortalSession, only?: Rec<Project>): Promise<Board[]> {
  const projects = only ? [only] : (await projectsOf(env, s.client.id)).filter((p) => p.data.status !== "cancelled");
  return Promise.all(
    projects.map(async (project) => {
      const [stages, all] = await Promise.all([stagesOf(env, project.id), itemsOf(env, project.id)]);
      const visible = stages.filter((st) => st.data.client_visible !== false);
      const ids = new Set(visible.map((st) => st.id));
      return { project, stages: visible, all, shared: all.filter((i) => i.data.show_client === true && ids.has(i.data.stage_id)) };
    }),
  );
}
/** One feature's part of the home page; a feature that fails leaves its part out rather than the page. */
async function partOf<T>(f: StudioFeature, fn: (() => Promise<T[]>) | null): Promise<T[]> {
  if (!fn) return [];
  try {
    return await fn();
  } catch (e) {
    console.error(`portal home: ${f.id} failed`, e instanceof Error ? e.message : e);
    return [];
  }
}
const LINK_SENT = (email: string) => `If ${email} can use our client portal, a new link is on its way to them. It works for ${LINK_DAYS} days.`;
/** Asks for links for everyone who may use the portal with this email address (at most three a day each). */
async function sendLinks(env: Env, email: string): Promise<string[]> {
  const rows = await env.DB.prepare("SELECT id FROM records WHERE entity = 'contact' AND deleted_at IS NULL AND lower(json_extract(data, '$.email')) = ? LIMIT 5").bind(email).all<{ id: string }>();
  const links: string[] = [];
  const since = new Date(Date.now() - 86_400_000).toISOString();
  for (const { id } of rows.results) {
    const contact = await getRec<Contact>(env.DB, id, "contact");
    const client = contact ? await getRec<Client>(env.DB, contact.data.client_id, "client") : null;
    if (!contact || !client || portalRefusal(contact, client)) continue;
    const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM records WHERE entity = 'notification' AND ref_id = ? AND json_extract(data, '$.kind') = 'portal_link' AND created_at >= ?").bind(contact.id, since).first<{ n: number }>();
    if ((recent?.n ?? 0) >= 3) continue;
    const brand = await brandOf(env);
    const { link } = await portalLink(env, contact);
    await notify(env, {
      client_id: client.id,
      to: [contact.id],
      kind: "portal_link",
      subject: `Your new link to ${brand.name}'s client portal`,
      text: `You asked for a new link to ${brand.name}'s client portal for ${client.data.name}. It signs you in on the device you open it on and works for ${LINK_DAYS} days. It's yours alone, so please don't forward it.`,
      link,
      entity: "contact",
      entity_id: contact.id,
    });
    await portalAudit(env, { contact, by: null }, `${contact.data.name} asked for a new portal link`);
    links.push(link);
  }
  return links;
}
export function portalBase(features: StudioFeature[]): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.post("/enter", async (c) => {
    await noPreview(c);
    await rateLimit(c.env, clientIp(c.req.raw), "studio-portal-enter", 30);
    const b = await body<{ token?: unknown }>(c.req.raw, 2000);
    const token = typeof b.token === "string" ? b.token.trim() : "";
    if (!token) throw bad("Open the link from your email or WhatsApp message.", "token");
    const { contact } = await readPortalToken(c.env, "studio-link", token);
    await startPortalSession(c, contact);
    await touch(c.env, contact);
    await portalAudit(c.env, { contact, by: null }, `${contact.data.name} opened the portal from their link`);
    return portalJson(c, { ok: true, days: SESSION_DAYS });
  });
  app.post("/link", async (c) => {
    await noPreview(c);
    await rateLimit(c.env, clientIp(c.req.raw), "studio-portal-link", 5);
    const b = await body<{ email?: unknown; website?: unknown }>(c.req.raw, 1000);
    const email = String(b.email ?? "").trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 200) throw bad("Enter the email address we know you by.", "email");
    const reply = { ok: true, message: LINK_SENT(email) };
    // A form field people can't see: anything typed in it came from a bot.
    if (b.website) return portalJson(c, reply);
    await rateLimit(c.env, email, "studio-portal-link-email", 3);
    // Demos hand the link back so it can be opened there and then; real installs answer first, so the timing doesn't tell.
    if (isDemo(c.env)) {
      const links = await sendLinks(c.env, email);
      return portalJson(c, links.length ? { ...reply, link: links[0], links } : reply);
    }
    c.executionCtx.waitUntil(sendLinks(c.env, email).then(() => undefined, (e: unknown) => console.error("portal link failed", e instanceof Error ? e.message : e)));
    return portalJson(c, reply);
  });
  app.post("/leave", async (c) => {
    await noPreview(c);
    const s = await portalSession(c).catch(() => null);
    endPortalSession(c);
    if (s) await portalAudit(c.env, s, `${s.contact.data.name} signed out of the portal`);
    return portalJson(c, { ok: true });
  });
  app.get("/me", async (c) => {
    const s = await portalSession(c);
    const env = c.env;
    const [brand, business, people, names, projects, modules] = await Promise.all([brandOf(env), businessOf(env), contactsOf(env, s.client.id), teamNames(env), projectsOf(env, s.client.id), modulesOf(env)]);
    const leads = [...new Set(projects.filter((p) => p.data.status !== "cancelled").map((p) => p.data.lead).filter(Boolean))];
    const manager = (s.client.data.manager && names.get(s.client.data.manager)) || null;
    const team = [...new Set([manager, ...leads.map((id) => names.get(id) ?? null)].filter((n): n is string => !!n))];
    if (s.preview) await portalAudit(env, s, `${s.by!.name} viewed the portal as ${s.contact.data.name}`);
    return portalJson(c, {
      contact: contactView(s.contact),
      client: clientView(s.client),
      brand: { name: brand.name, short: brand.short, colour: brand.colour, logo: !!brand.logo, powered: brand.powered === true },
      agency: { name: brand.name, phone: business.phone, email: business.email, website: business.website },
      people: people.filter((p) => p.data.portal === true || p.id === s.contact.id).map(personView),
      manager,
      team,
      modules,
      days: { link: LINK_DAYS, session: SESSION_DAYS },
      preview: s.preview ? { by: s.by!.name, refused: portalRefusal(s.contact, s.client) } : null,
    });
  });
  app.get("/home", async (c) => {
    const s = await portalSession(c);
    const env = c.env;
    const boards = await boardsOf(env, s);
    const since = `${addDays(todayOf(env), -30)}T00:00:00`;
    const [needs, updates] = await Promise.all([
      Promise.all(features.map((f) => partOf<NeedsYouItem>(f, f.needsYou ? () => f.needsYou!(env, s) : null))),
      Promise.all(features.map((f) => partOf<HomeUpdate>(f, f.homeUpdates ? () => f.homeUpdates!(env, s) : null))),
    ]);
    const needsYou = [...boardNeeds(boards), ...needs.flat()].map(needView).sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
    const recent = [...boardUpdates(boards, since), ...updates.flat()].map(updateView).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
    return portalJson(c, { today: todayOf(env), needs_you: needsYou, projects: boards.map(projectCard), updates: recent });
  });
  app.get("/projects", async (c) => {
    const s = await portalSession(c);
    const boards = await boardsOf(c.env, s);
    return portalJson(c, { today: todayOf(c.env), projects: boards.map(projectCard) });
  });
  app.get("/projects/:id", async (c) => {
    const s = await portalSession(c);
    const project = await getRec<Project>(c.env.DB, c.req.param("id"), "project");
    // Another client's project, a cancelled one and one that doesn't exist look the same.
    if (!project || project.parent_id !== s.client.id || project.data.client_id !== s.client.id || project.data.status === "cancelled") throw new HttpError(404, "There's no such project in your portal.");
    const [[board], names] = await Promise.all([boardsOf(c.env, s, project), teamNames(c.env)]);
    return portalJson(c, { today: todayOf(c.env), project: projectDetail(board!, names) });
  });
  return app;
}
