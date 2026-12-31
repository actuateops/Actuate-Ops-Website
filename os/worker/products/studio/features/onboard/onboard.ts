// A new client and everything it starts with, in one go (POST
// /api/studio/onboard): the client; its contacts, each with a portal key
// (core.ts createContact); and for each chosen service a project built from
// the playbook in use (a saved copy or the built-in one), with its stages
// (createStage), items (createItem, so progress is right from the start),
// deliverables, requests and access items.
//
// check() reads the whole request and names the field of every problem
// before anything is written. create() then writes, and if any write fails
// it removes everything under the new client, so nothing is left
// half-made. The audit trail keeps what happened, including the undo.
import { addDays } from "../../../../../shared/dates.ts";
import { cleanRecord, type FieldError } from "../../../../../shared/schema.ts";
import { isDate, planFromPlaybook, PlaybookError, type Plan } from "../../../../../shared/products/studio/playbooks.ts";
import { GROUP_COLOURS, SERVICES, type GroupColour, type Service } from "../../../../../shared/products/studio/vocab.ts";
import { audit, createRec, listAll } from "../../../../db.ts";
import { can, todayOf, type Ctx } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { HttpError, uid } from "../../../../http.ts";
import { createContact, createItem, createStage, studioDef, type Client, type ClientStatus } from "../../core.ts";
import { playbooksInUse, savedPlaybooks, type PlaybookInUse } from "./saved.ts";
import { accessData, deliverableData, itemData, requestData, stageData } from "./shape.ts";

/** Statuses a new client may start in (not Left). */
export const NEW_CLIENT_STATUSES: ClientStatus[] = ["lead", "onboarding", "active", "paused"];
export const MAX_CONTACTS = 20;
/** A start date within this many days of today, so a mistyped year can't plan a board years away. */
export const START_WINDOW = 366;
/**
 * The most database queries one onboarding may plan for. A Worker on
 * Workers Paid may make 1,000 D1 queries per request (DEPLOY.md); this
 * leaves room for the undo. All seven built-in playbooks at once need
 * about 860.
 */
export const QUERY_BUDGET = 950;

export interface Counts {
  contacts: number;
  projects: number;
  stages: number;
  items: number;
  deliverables: number;
  requests: number;
  access: number;
}

interface ClientIn {
  name: string;
  industry: string;
  city: string;
  website: string;
  manager: string;
  status: ClientStatus;
  colour: GroupColour;
}
type ContactIn = Record<string, unknown> & { name: string; email: string };
interface ServiceIn {
  service: Service;
  label: string;
  name: string;
  start: string;
  billing: "one_time" | "monthly";
  fee: number | null;
  lead: string;
  /** Planned with the parts this role may create: no deliverables or requests without Approvals, no access items without Access. */
  plan: Plan;
  source: PlaybookInUse["source"];
}
export interface Checked {
  client: ClientIn;
  contacts: ContactIn[];
  services: ServiceIn[];
  counts: Counts;
  /** An upper bound on the queries create() makes. */
  queries: number;
  errors: FieldError[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim() : typeof v === "number" ? String(v) : "");
const labelOf = (service: string) => SERVICES.find((s) => s.value === service)?.label ?? service;

/** "saffrontable.example" → "https://saffrontable.example"; null when it isn't a web address. */
function website(v: string): string | null {
  if (!v) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    if (!["http:", "https:"].includes(u.protocol) || !u.hostname.includes(".") || /\s/.test(v)) return null;
    return withScheme;
  } catch {
    return null;
  }
}

/** The group colour fewest clients have, so new clients stand apart on boards. */
function freshColour(clients: { data: { colour?: string } }[]): GroupColour {
  const used = new Map<string, number>();
  for (const c of clients) used.set(c.data.colour ?? "", (used.get(c.data.colour ?? "") ?? 0) + 1);
  return [...GROUP_COLOURS].sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0))[0]!;
}

/** Every problem with an onboarding request, each naming its field ("contacts[1].email"), and what it would make. */
export async function check(c: Ctx, body: Record<string, unknown>): Promise<Checked> {
  const env = c.env;
  const errors: FieldError[] = [];
  const add = (field: string, message: string) => void errors.push({ field, message });
  const today = todayOf(env);
  const [clients, users, saved] = await Promise.all([
    listAll<Client>(env.DB, "client"),
    env.DB.prepare("SELECT id, status FROM users").all<{ id: string; status: string }>(),
    savedPlaybooks(env),
  ]);
  const team = new Set(users.results.filter((u) => u.status !== "disabled").map((u) => u.id));

  // ---- The company ----
  const cb = isObj(body.client) ? body.client : {};
  const statusIn = str(cb.status) || "onboarding";
  const site = website(str(cb.website));
  const client: ClientIn = {
    name: str(cb.name).replace(/\s+/g, " "),
    industry: str(cb.industry),
    city: str(cb.city),
    website: site ?? "",
    manager: str(cb.manager),
    status: (NEW_CLIENT_STATUSES as string[]).includes(statusIn) ? (statusIn as ClientStatus) : "onboarding",
    colour: freshColour(clients),
  };
  if (!isObj(body.client)) add("client", "Fill in the company's details.");
  if (!client.name) add("client.name", "Write the client's name.");
  else if (clients.some((x) => x.data.name?.trim().toLowerCase() === client.name.toLowerCase())) add("client.name", `There's already a client called "${client.name}". Open them from Clients, or use another name.`);
  if (site === null) add("client.website", "Write the website's address, like https://example.com, or leave it empty.");
  if (client.manager && !team.has(client.manager)) add("client.manager", "Choose someone on your team.");
  if (!(NEW_CLIENT_STATUSES as string[]).includes(statusIn)) add("client.status", "Choose Lead, Onboarding, Active or Paused.");
  const clientRes = cleanRecord(studioDef("client"), client as unknown as Record<string, unknown>);
  if (!clientRes.ok && !errors.some((e) => e.field === `client.${clientRes.error.field}`)) add(`client.${clientRes.error.field}`, clientRes.error.message);

  // ---- The people ----
  const contacts: ContactIn[] = [];
  if (!Array.isArray(body.contacts) || body.contacts.length === 0) add("contacts", "Add at least one person from the client.");
  else if (body.contacts.length > MAX_CONTACTS) add("contacts", `Add up to ${MAX_CONTACTS} people here, and the rest on the client's page later.`);
  else {
    const emails = new Map<string, string>();
    body.contacts.forEach((raw, i) => {
      const at = `contacts[${i}]`;
      const x = isObj(raw) ? raw : {};
      const email = str(x.email).toLowerCase();
      const phone = str(x.phone);
      const notify = str(x.notify) || (email ? "email" : phone ? "whatsapp" : "none");
      const data = {
        client_id: "x",
        client_name: "x",
        name: str(x.name).replace(/\s+/g, " "),
        title: str(x.title),
        email,
        phone,
        can_approve: x.can_approve === true,
        portal: x.portal === true,
        notify,
        digest: str(x.digest) || "instant",
        status: "active",
      };
      const before = errors.length;
      if (!data.name) add(`${at}.name`, "Write this person's name.");
      const res = cleanRecord(studioDef("contact"), data);
      if (!res.ok && !errors.some((e) => e.field === `${at}.${res.error.field}`)) add(`${at}.${res.error.field}`, res.error.field === "notify" ? "Choose email, WhatsApp or no messages." : res.error.message);
      if (res.ok) {
        if (res.data.notify === "email" && !res.data.email) add(`${at}.email`, "Add an email address, or choose another way to send them updates.");
        if (res.data.notify === "whatsapp" && !res.data.phone) add(`${at}.phone`, "Add a mobile number for WhatsApp, or choose another way to send them updates.");
        const mail = String(res.data.email ?? "");
        if (mail && emails.has(mail)) add(`${at}.email`, `This email is already used for ${emails.get(mail)}.`);
        else if (mail) emails.set(mail, data.name || "someone above");
      }
      if (res.ok && errors.length === before) contacts.push(res.data as ContactIn);
    });
  }

  // ---- The services, each planned from its playbook ----
  const inUse = playbooksInUse(saved);
  const services: ServiceIn[] = [];
  const withApprovals = can(c, "approvals", "edit");
  const withAccess = can(c, "access", "edit");
  const withFee = can(c, "billing", "edit");
  const seenService = new Set<string>();
  const list = body.services ?? [];
  if (!Array.isArray(list)) add("services", "Send the services as a list.");
  else if (list.length > SERVICES.length) add("services", `Choose each service once (${SERVICES.length} at most).`);
  else {
    if (list.length && !can(c, "projects", "edit")) throw new HttpError(403, "Your role can't add projects.");
    list.forEach((raw, i) => {
      const at = `services[${i}]`;
      const x = isObj(raw) ? raw : {};
      const service = str(x.service);
      const entry = inUse.find((p) => p.service === service);
      if (!entry) return add(`${at}.service`, "Choose a service from the list.");
      if (seenService.has(service)) return add(`${at}.service`, `${entry.label} is already chosen.`);
      seenService.add(service);
      const before = errors.length;
      const start = str(x.start);
      if (!isDate(start)) add(`${at}.start`, "Choose the date the work starts.");
      else if (start < addDays(today, -START_WINDOW) || start > addDays(today, START_WINDOW)) add(`${at}.start`, "Choose a start date within a year of today.");
      const billing = str(x.billing) || entry.playbook.billing;
      if (billing !== "one_time" && billing !== "monthly") add(`${at}.billing`, "Choose one-time or monthly.");
      let fee: number | null = null;
      if (withFee && x.fee !== undefined && x.fee !== null && x.fee !== "") {
        if (typeof x.fee !== "number" || !Number.isInteger(x.fee) || x.fee < 0 || x.fee > 1e13) add(`${at}.fee`, "Write the fee in rupees, or leave it empty.");
        else fee = x.fee;
      }
      const lead = str(x.lead) || client.manager;
      if (lead && !team.has(lead)) add(`${at}.lead`, "Choose someone on your team.");
      const name = str(x.name).replace(/\s+/g, " ") || entry.label;
      if (name.length > 200) add(`${at}.name`, "The project's name is too long (200 characters at most).");
      if (entry.errors.length) {
        const first = entry.errors[0]!;
        add(`${at}.service`, `The saved ${entry.label} playbook can't be used yet (${first.field}): ${first.message} An owner can fix it in Settings → Playbooks, or go back to the built-in one.`);
      }
      if (errors.length > before) return;
      let plan: Plan;
      try {
        plan = planFromPlaybook(entry.playbook, start);
      } catch (err) {
        if (err instanceof PlaybookError) return add(`${at}.service`, `The ${entry.label} playbook can't be used: ${err.message}`);
        throw err;
      }
      if (!withApprovals) plan = { ...plan, deliverables: [], requests: [] };
      if (!withAccess) plan = { ...plan, access: [] };
      services.push({ service: entry.service, label: entry.label, name, start, billing: billing as ServiceIn["billing"], fee, lead, plan, source: entry.source });
    });
  }

  // Access is one checklist per client: the same access asked for by two services is listed once.
  const seenAccess = new Set<string>();
  for (const s of services) {
    s.plan = {
      ...s.plan,
      access: s.plan.access.filter((a) => {
        const k = `${a.system}\u0000${a.what.trim().toLowerCase()}`;
        if (seenAccess.has(k)) return false;
        seenAccess.add(k);
        return true;
      }),
    };
  }
  const counts: Counts = {
    contacts: contacts.length,
    projects: services.length,
    stages: services.reduce((n, s) => n + s.plan.stages.length, 0),
    items: services.reduce((n, s) => n + s.plan.items.length, 0),
    deliverables: services.reduce((n, s) => n + s.plan.deliverables.length, 0),
    requests: services.reduce((n, s) => n + s.plan.requests.length, 0),
    access: services.reduce((n, s) => n + s.plan.access.length, 0),
  };
  // The queries this request makes: five for these checks, then for create() an insert and an audit
  // line for each record, plus a stage's check of its project and an item's check of its stage and its
  // project's progress (a count and a read; never a write, since every new item is not started), and
  // the closing audit line.
  const queries = 5 + 2 + 2 * counts.contacts + 2 * counts.projects + 3 * counts.stages + 5 * counts.items + 2 * (counts.deliverables + counts.requests + counts.access) + 1;
  if (!errors.length && queries > QUERY_BUDGET) add("services", `That's more than can be set up in one go (${counts.items} board items). Choose fewer services now.`);
  return { client, contacts, services, counts, queries, errors };
}

/** What the wizard's last step shows: what will be made, per project. */
export function preview(ch: Checked) {
  return {
    ok: true,
    counts: ch.counts,
    projects: ch.services.map((s) => ({
      service: s.service,
      name: s.name,
      playbook: s.plan.playbook,
      source: s.source,
      billing: s.billing,
      start: s.start,
      due: s.billing === "monthly" ? "" : s.plan.end,
      stages: s.plan.stages.map((st) => ({ name: st.name, colour: st.colour })),
      items: s.plan.items.length,
      deliverables: s.plan.deliverables.length,
      requests: s.plan.requests.length,
      access: s.plan.access.length,
    })),
  };
}

/** Removes the client and everything made under it (its contacts, projects, access items, and the projects' stages, items, deliverables and requests). */
async function undo(env: Env, clientId: string): Promise<void> {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM records WHERE parent_id IN (SELECT id FROM records WHERE entity = 'project' AND parent_id = ?)").bind(clientId),
    env.DB.prepare("DELETE FROM records WHERE parent_id = ? OR id = ?").bind(clientId, clientId),
  ]);
}

export interface Created {
  id: string;
  name: string;
  counts: Counts;
  projects: { id: string; name: string; service: Service }[];
}

/** Writes everything check() planned. If any write fails, everything it made goes again. */
export async function create(env: Env, ch: Checked, by: string): Promise<Created> {
  const clientId = uid("cli_");
  const today = todayOf(env);
  const name = ch.client.name;
  const projects: Created["projects"] = [];
  try {
    await createRec(env.DB, "client", { ...ch.client }, { user: by, id: clientId, today });
    for (const x of ch.contacts) await createContact(env, { ...x, client_id: clientId, client_name: name }, by);
    for (const s of ch.services) {
      const projectId = uid("pro_");
      await createRec(
        env.DB,
        "project",
        {
          client_id: clientId,
          client_name: name,
          name: s.name,
          service: s.service,
          billing: s.billing,
          status: s.start > today ? "planning" : "active",
          start: s.start,
          due: s.billing === "monthly" ? "" : s.plan.end,
          fee: s.fee,
          lead: s.lead,
          summary: "",
          internal_note: "",
          progress: 0,
          playbook: s.plan.playbook,
          last_invoiced: "",
        },
        { user: by, id: projectId, today },
      );
      projects.push({ id: projectId, name: s.name, service: s.service });
      const stageIds: string[] = [];
      for (const st of s.plan.stages) stageIds.push((await createStage(env, stageData(projectId, st), by)).id);
      const itemIds: string[] = [];
      for (const it of s.plan.items) itemIds.push((await createItem(env, itemData(projectId, s.name, stageIds[it.stage]!, it), by)).id);
      for (const d of s.plan.deliverables) await createRec(env.DB, "deliverable", deliverableData(projectId, s.name, d.item === null ? "" : itemIds[d.item]!, d), { user: by, today });
      for (const r of s.plan.requests) await createRec(env.DB, "request", requestData(projectId, s.name, r), { user: by, today });
      for (const a of s.plan.access) await createRec(env.DB, "access", accessData(clientId, name, projectId, a), { user: by, today });
    }
  } catch (err) {
    try {
      await undo(env, clientId);
      await audit(env.DB, by, "delete", "client", clientId, `${name}: onboarding stopped part way, so everything it made was removed`);
    } catch (undoErr) {
      console.error("Onboarding's undo failed", undoErr);
    }
    if (err instanceof HttpError && err.status < 500) throw err;
    console.error("Onboarding failed", err);
    throw new HttpError(500, "The client couldn't be created, so nothing was saved. Try again in a moment.");
  }
  const n = ch.counts;
  await audit(env.DB, by, "create", "client", clientId, `${name}: onboarded with ${n.contacts} ${n.contacts === 1 ? "contact" : "contacts"} and ${n.projects} ${n.projects === 1 ? "project" : "projects"} (${ch.services.map((s) => labelOf(s.service)).join(", ") || "no services yet"})`);
  return { id: clientId, name, counts: ch.counts, projects };
}
