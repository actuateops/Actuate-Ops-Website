// The team's client API, at /api/studio/clients/...:
//   GET    /                          the Clients board: every client with its services, progress,
//                                    next due date, who the work waits on and portal contacts
//   GET    /:id                       a client's page: the client, contacts and projects
//   PATCH  /:id                       a client's change (status, manager, details)
//   POST   /:id/contacts              a new contact
//   PATCH  /:id/contacts/:contact     a contact's change
//   DELETE /:id/contacts/:contact     a contact is removed (kept for the log; their portal access stops)
// Clients and contacts are written through core.ts's rules (portal keys,
// Left). Every route checks the Clients module (edit to change anything).
// Contacts never carry their portal key; fees need Billing.
import { Hono } from "hono";
import type { Rec } from "../../../../../shared/schema.ts";
import { SERVICES } from "../../../../../shared/products/studio/vocab.ts";
import { can, need, todayOf, type AppEnv } from "../../../../context.ts";
import { listAll, withNames } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import { bad, body, notFound } from "../../../../http.ts";
import { clientOf, contactOf, contactsOf, createContact, progressFrom, projectsOf, studioDef, updateClient, updateContact, type Client, type Contact, type Item, type Project, type Stage } from "../../core.ts";
import { currentStage, itemView, nextDue, projectView, rightsOf, stageView, teamPeople } from "../projects/views.ts";
import { contactView } from "./views.ts";
export const clientsApi = new Hono<AppEnv>();
const CLIENT_KEYS = ["name", "status", "industry", "city", "website", "manager", "colour", "email", "phone", "gstin", "address", "portal_welcome", "notes"] as const;
const CONTACT_KEYS = ["name", "title", "email", "phone", "can_approve", "portal", "notify", "digest"] as const;
function pick(input: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in input) out[k] = input[k];
  return out;
}
const serviceOrder = (s: string) => SERVICES.findIndex((x) => x.value === s);
/** Work in these statuses is with us; "Waiting on client" is with them. Not started and done are with nobody yet. */
const WITH_US = new Set(["working", "stuck", "review"]);
async function contactOn(env: Env, clientId: string, contactId: string): Promise<Rec<Contact>> {
  const ct = await contactOf(env, contactId);
  if (ct.data.client_id !== clientId || ct.data.status === "removed") throw notFound("Contact");
  return ct;
}
// ---------- The Clients board ----------
clientsApi.get("/", async (c) => {
  need(c, "clients");
  const seesProjects = can(c, "projects");
  const clients = await listAll<Client>(c.env.DB, "client", { sort: "title" });
  const projects = seesProjects ? await listAll<Project>(c.env.DB, "project") : [];
  const projectClient = new Map(projects.map((p) => [p.id, p.data.client_id]));
  const items = seesProjects ? (await c.env.DB.prepare("SELECT parent_id, status, day FROM records WHERE entity = 'item' AND deleted_at IS NULL").all<{ parent_id: string; status: string; day: string | null }>()).results : [];
  const contacts = (await c.env.DB.prepare("SELECT parent_id, json_extract(data, '$.portal') AS portal FROM records WHERE entity = 'contact' AND deleted_at IS NULL AND status = 'active'").all<{ parent_id: string; portal: number | boolean | null }>()).results;
  const live = new Set(projects.filter((p) => p.data.status !== "cancelled").map((p) => p.id));
  const rows = clients.map((cl) => {
    const own = projects.filter((p) => p.data.client_id === cl.id && p.data.status !== "cancelled");
    const work = items.filter((i) => live.has(i.parent_id) && projectClient.get(i.parent_id) === cl.id).map((i) => ({ status: i.status, due: i.day ?? "" }));
    const people = contacts.filter((x) => x.parent_id === cl.id);
    return {
      id: cl.id,
      name: cl.data.name,
      status: cl.data.status,
      colour: cl.data.colour,
      city: cl.data.city,
      industry: cl.data.industry,
      manager: cl.data.manager,
      services: [...new Set(own.map((p) => p.data.service))].sort((a, b) => serviceOrder(a) - serviceOrder(b)),
      projects: own.length,
      progress: progressFrom(work.filter((w) => w.status === "done").length, work.length),
      items: work.length,
      next_due: nextDue(work),
      waiting: { us: work.filter((w) => WITH_US.has(w.status)).length, client: work.filter((w) => w.status === "waiting_client").length },
      contacts: people.length,
      portal: people.filter((x) => x.portal === 1 || x.portal === true).length,
    };
  });
  return c.json({ clients: rows, people: await teamPeople(c.env), rights: rightsOf(c), projects: seesProjects, today: todayOf(c.env) });
});
// ---------- A client's page ----------
clientsApi.get("/:id", async (c) => {
  need(c, "clients");
  const id = c.req.param("id");
  const client = await clientOf(c.env, id);
  const contacts = await contactsOf(c.env, id);
  const seesProjects = can(c, "projects");
  const projects = seesProjects ? await projectsOf(c.env, id) : [];
  const ids = projects.map((p) => p.id);
  const [stages, items] = ids.length ? await Promise.all([listAll<Stage>(c.env.DB, "stage", { parents: ids }), listAll<Item>(c.env.DB, "item", { parents: ids })]) : [[], []];
  const order = <T extends { order: number }>(a: Rec<T>, b: Rec<T>) => (a.data.order ?? 0) - (b.data.order ?? 0) || a.created_at.localeCompare(b.created_at);
  return c.json({
    client: { ...client.data, id: client.id, updated_at: client.updated_at },
    contacts: contacts.map(contactView),
    projects: projects.map((p) => {
      const st = stages.filter((s) => s.data.project_id === p.id).sort(order).map(stageView);
      const its = items.filter((i) => i.data.project_id === p.id).map(itemView);
      const now = currentStage(st, its);
      return { ...projectView(c, p), items: its.length, done: its.filter((i) => i.status === "done").length, current_stage: now ? { name: now.name, colour: now.colour } : null, next_due: nextDue(its) };
    }),
    people: await teamPeople(c.env),
    rights: rightsOf(c),
    projects_visible: seesProjects,
    today: todayOf(c.env),
  });
});
clientsApi.patch("/:id", async (c) => {
  const u = need(c, "clients", "edit");
  const id = c.req.param("id");
  await clientOf(c.env, id);
  const patch = pick(await body(c.req.raw, 50_000), CLIENT_KEYS);
  if ("name" in patch && !String(patch.name ?? "").trim()) throw bad("Give the client a name.", "name");
  if (!Object.keys(patch).length) throw bad("There's nothing to change.");
  const rec = await updateClient(c.env, id, patch, u.id);
  return c.json({ client: { ...rec.data, id: rec.id, updated_at: rec.updated_at } });
});
// ---------- Contacts ----------
clientsApi.post("/:id/contacts", async (c) => {
  const u = need(c, "clients", "edit");
  const id = c.req.param("id");
  await clientOf(c.env, id);
  const input = pick(await body(c.req.raw, 20_000), CONTACT_KEYS);
  if (!String(input.name ?? "").trim()) throw bad("Give the contact's name.", "name");
  const data = await withNames(c.env.DB, studioDef("contact"), { ...input, client_id: id, status: "active" });
  const rec = await createContact(c.env, data, u.id);
  return c.json({ contact: contactView(rec) }, 201);
});
clientsApi.patch("/:id/contacts/:contact", async (c) => {
  const u = need(c, "clients", "edit");
  const id = c.req.param("id");
  const cur = await contactOn(c.env, id, c.req.param("contact"));
  const patch = pick(await body(c.req.raw, 20_000), CONTACT_KEYS);
  if ("name" in patch && !String(patch.name ?? "").trim()) throw bad("Give the contact's name.", "name");
  if (!Object.keys(patch).length) throw bad("There's nothing to change.");
  const rec = await updateContact(c.env, cur.id, patch, u.id);
  return c.json({ contact: contactView(rec) });
});
clientsApi.delete("/:id/contacts/:contact", async (c) => {
  const u = need(c, "clients", "edit");
  const id = c.req.param("id");
  const cur = await contactOn(c.env, id, c.req.param("contact"));
  // Kept as Removed, so the notification log still names them; the new portal key stops their links at once.
  await updateContact(c.env, cur.id, { status: "removed" }, u.id);
  return c.json({ ok: true });
});
