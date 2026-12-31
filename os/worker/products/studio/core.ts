// Studio OS's shared loaders and rules on the server, used by every
// feature: the records' data types, loaders that 404 on a missing or
// deleted record (clientOf, projectOf...), lists in board order, the
// progress rule and the rules for writing clients, contacts, projects,
// stages and items. Features import from here instead of reading each
// other's files.
//
// The rules run on generic writes (/api/r/...) through features/records'
// hooks, and features call them from their own routes too (a board's
// in-place and bulk edits use updateItem, so progress and done_at stay
// right). index.ts joins hooks with Object.assign, so no other feature may
// add hooks for client, contact, project, stage, item or notification:
// a second one would replace these.
//
// "client" is also CA OS's record and "proposal" Event OS's, so nothing
// here reads ENTITIES[name]: db.ts reads definitions through the database's
// bound product (worker/index.ts binds it on every request and scheduled
// run), and studioDef() asks for Studio's own.
import { entityOf } from "../../../shared/entities.ts";
import type { EntityDef, Rec } from "../../../shared/schema.ts";
import type { GroupColour, Priority, Service } from "../../../shared/products/studio/vocab.ts";
import { audit, createRec, deleteRec, getRec, listAll, listRecs, mustGet, updateRec } from "../../db.ts";
import type { Env } from "../../env.ts";
import { HttpError, nowIso } from "../../http.ts";
// ---------- The records' data ----------
export type ClientStatus = "lead" | "onboarding" | "active" | "paused" | "left";
export interface Client {
  name: string;
  status: ClientStatus;
  industry: string;
  city: string;
  website: string;
  manager: string;
  colour: GroupColour;
  email: string;
  phone: string;
  gstin: string;
  address: string;
  portal_welcome: string;
  notes: string;
}
export interface Contact {
  client_id: string;
  client_name: string;
  name: string;
  title: string;
  email: string;
  phone: string;
  can_approve: boolean;
  portal: boolean;
  notify: "email" | "whatsapp" | "none";
  digest: "instant" | "daily";
  status: "active" | "removed";
  portal_key: string;
  last_seen: string;
}
export type ProjectStatus = "planning" | "active" | "waiting" | "on_hold" | "done" | "cancelled";
export interface Project {
  client_id: string;
  client_name: string;
  name: string;
  service: Service;
  billing: "one_time" | "monthly";
  status: ProjectStatus;
  start: string;
  due: string;
  /** Paise. Missing for roles without Billing. */
  fee?: number | null;
  lead: string;
  summary: string;
  internal_note: string;
  /** 0 to 100: the share of its items that are done. */
  progress: number;
  playbook: string;
  /** YYYY-MM */
  last_invoiced: string;
}
export interface Stage {
  project_id: string;
  name: string;
  colour: GroupColour;
  order: number;
  client_visible: boolean;
}
export type ItemStatus = "not_started" | "working" | "stuck" | "waiting_client" | "review" | "done";
export interface Item {
  project_id: string;
  project_name: string;
  stage_id: string;
  title: string;
  status: ItemStatus;
  priority: Priority;
  owner: string;
  start: string;
  due: string;
  show_client: boolean;
  description: string;
  internal_note: string;
  order: number;
  /** ISO time it was last marked done; "" while it isn't. */
  done_at: string;
}
export type NotificationKind = "portal_link" | "approval_needed" | "request" | "reply" | "report_ready" | "invoice" | "ticket_update" | "meeting_shared" | "weekly_update" | "proposal";
export interface Notification {
  client_id: string;
  contact_id: string;
  contact_name: string;
  channel: "email" | "whatsapp" | "";
  kind: NotificationKind;
  subject: string;
  body: string;
  link: string;
  entity: string;
  entity_id: string;
  status: "queued" | "waiting" | "sent" | "simulated" | "failed" | "skipped";
  sent_at: string;
  error: string;
  batch: string;
}
/** Studio OS's own definition of a kind of record (never CA OS's client or Event OS's proposal). */
export function studioDef(name: string): EntityDef {
  const def = entityOf("studio", name);
  if (!def) throw new HttpError(404, `There's no such kind of record: ${name}.`);
  return def;
}
// ---------- Loaders ----------
export const clientOf = (env: Env, id: string) => mustGet<Client>(env.DB, id, "client");
export const contactOf = (env: Env, id: string) => mustGet<Contact>(env.DB, id, "contact");
export const projectOf = (env: Env, id: string) => mustGet<Project>(env.DB, id, "project");
export const stageOf = (env: Env, id: string) => mustGet<Stage>(env.DB, id, "stage");
export const itemOf = (env: Env, id: string) => mustGet<Item>(env.DB, id, "item");
/** A client's contacts by name: active ones, or everyone with `all`. */
export async function contactsOf(env: Env, clientId: string, o: { all?: boolean } = {}): Promise<Rec<Contact>[]> {
  return listAll<Contact>(env.DB, "contact", { parent: clientId, sort: "title", ...(o.all ? {} : { status: ["active"] }) });
}
/** A client's projects by name. */
export const projectsOf = (env: Env, clientId: string) => listAll<Project>(env.DB, "project", { parent: clientId, sort: "title" });
const byOrder = <T extends { order: number }>(a: Rec<T>, b: Rec<T>) => (a.data.order ?? 0) - (b.data.order ?? 0) || a.created_at.localeCompare(b.created_at);
/** A project's stages in board order. */
export const stagesOf = async (env: Env, projectId: string) => (await listAll<Stage>(env.DB, "stage", { parent: projectId })).sort(byOrder);
/** A project's items in board order (within each stage). */
export const itemsOf = async (env: Env, projectId: string) => (await listAll<Item>(env.DB, "item", { parent: projectId })).sort(byOrder);
/** The record of a kind with this exact title (any case), optionally under one parent: for demo data that builds on the base seed. */
export async function byTitle<T = Record<string, unknown>>(env: Env, entity: string, title: string, parent?: string): Promise<Rec<T> | null> {
  const want = title.trim().toLowerCase();
  const list = await listAll<T>(env.DB, entity, { q: title, ...(parent ? { parent } : {}) });
  return list.find((r) => r.title.toLowerCase() === want) ?? null;
}
// ---------- Progress ----------
/** Done out of all, as a whole percentage: 0 with nothing to count. */
export const progressFrom = (done: number, total: number) => (total > 0 ? Math.round((100 * done) / total) : 0);
/** The share of these items that are done (every item counts; none are ignored). */
export const progressOf = (items: { status: string | null }[]) => progressFrom(items.filter((i) => i.status === "done").length, items.length);
/** Works out a project's progress from its items and saves it when it changed. */
export async function refreshProgress(env: Env, projectId: string): Promise<number> {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END), 0) AS done FROM records WHERE entity = 'item' AND parent_id = ? AND deleted_at IS NULL")
    .bind(projectId)
    .first<{ n: number; done: number }>();
  const progress = progressFrom(row?.done ?? 0, row?.n ?? 0);
  const project = await getRec<Project>(env.DB, projectId, "project");
  if (project && project.data.progress !== progress) await updateRec(env.DB, "project", projectId, { progress }, { quiet: true });
  return progress;
}
// ---------- Portal keys ----------
/** A new random portal key. Changing a contact's key stops every link and sign-in made with the old one. */
export const newPortalKey = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
/** Gives each of a client's contacts a new portal key (the client left). */
async function cancelClientKeys(env: Env, clientId: string, by: string | null): Promise<void> {
  for (const c of await contactsOf(env, clientId, { all: true })) await updateRec(env.DB, "contact", c.id, { portal_key: newPortalKey() }, { user: by, quiet: true });
  await audit(env.DB, by, "update", "client", clientId, "Portal access cancelled for every contact: the client left");
}
// ---------- Rules for writes ----------
const count = async (env: Env, entity: string, parent: string) => (await listRecs(env.DB, entity, { parent, limit: 1 })).total;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Soft-deletes the records under a parent (never invoices or payments). */
async function deleteChildren(env: Env, parentId: string): Promise<void> {
  await env.DB.prepare("UPDATE records SET deleted_at = ? WHERE parent_id = ? AND deleted_at IS NULL AND entity NOT IN ('invoice', 'payment')").bind(nowIso(), parentId).run();
}
/** A client's change. Setting it to Left cancels every contact's portal access. */
export async function updateClient(env: Env, id: string, patch: Record<string, unknown>, by: string | null): Promise<Rec<Client>> {
  const cur = await clientOf(env, id);
  const out = await updateRec<Client>(env.DB, "client", id, patch, { user: by });
  if (out.data.status === "left" && cur.data.status !== "left") await cancelClientKeys(env, id, by);
  return out;
}
/** A client goes only once it has no projects and no invoices; its contacts and other records go with it. */
export async function removeClient(env: Env, id: string, by: string | null): Promise<void> {
  await clientOf(env, id);
  const projects = await count(env, "project", id);
  if (projects) throw new HttpError(409, `This client has ${plural(projects, "project", "projects")}. Delete ${projects === 1 ? "it" : "them"} first, or set the client to Left to keep their history.`);
  if (await count(env, "invoice", id)) throw new HttpError(409, "This client has invoices, which are kept for your records. Set the client to Left instead.");
  await deleteRec(env.DB, "client", id, { user: by });
  await deleteChildren(env, id);
}
/** A new contact, with its own portal key. */
export async function createContact(env: Env, data: Record<string, unknown>, by: string | null): Promise<Rec<Contact>> {
  return createRec<Contact>(env.DB, "contact", { ...data, portal_key: newPortalKey() }, { user: by });
}
/** A contact's change. Turning the portal off or removing them gives a new key, so their links and sign-ins stop at once. */
export async function updateContact(env: Env, id: string, patch: Record<string, unknown>, by: string | null): Promise<Rec<Contact>> {
  const cur = await contactOf(env, id);
  const out = await updateRec<Contact>(env.DB, "contact", id, patch, { user: by });
  const lost = (cur.data.portal && !out.data.portal) || (cur.data.status !== "removed" && out.data.status === "removed");
  return lost ? updateRec<Contact>(env.DB, "contact", id, { portal_key: newPortalKey() }, { user: by, quiet: true }) : out;
}
/** A project goes with its stages, items and everything else under it. */
export async function removeProject(env: Env, id: string, by: string | null): Promise<void> {
  await projectOf(env, id);
  await deleteRec(env.DB, "project", id, { user: by });
  await deleteChildren(env, id);
}
/** A new stage, on a project that exists. */
export async function createStage(env: Env, data: Record<string, unknown>, by: string | null): Promise<Rec<Stage>> {
  if (typeof data.project_id === "string" && data.project_id && !(await getRec(env.DB, data.project_id, "project"))) throw new HttpError(400, "That project doesn't exist.", "project_id");
  return createRec<Stage>(env.DB, "stage", data, { user: by });
}
/** A stage goes only once it's empty. */
export async function removeStage(env: Env, id: string, by: string | null): Promise<void> {
  await stageOf(env, id);
  const n = (await listRecs(env.DB, "item", { ref: id, limit: 1 })).total;
  if (n) throw new HttpError(409, `This stage has ${plural(n, "item", "items")}. Move ${n === 1 ? "it" : "them"} to another stage or delete ${n === 1 ? "it" : "them"} first.`);
  await deleteRec(env.DB, "stage", id, { user: by });
}
/** An item's stage must be on its project. */
async function checkStage(env: Env, projectId: unknown, stageId: unknown): Promise<void> {
  if (typeof stageId !== "string" || !stageId) return;
  const st = await getRec<Stage>(env.DB, stageId, "stage");
  if (!st || st.data.project_id !== projectId) throw new HttpError(400, "Choose a stage on this item's project.", "stage_id");
}
/** A new item. done_at is set if it starts as done, and the project's progress is worked out again. */
export async function createItem(env: Env, data: Record<string, unknown>, by: string | null): Promise<Rec<Item>> {
  await checkStage(env, data.project_id, data.stage_id);
  const rec = await createRec<Item>(env.DB, "item", { ...data, done_at: data.status === "done" ? nowIso() : "" }, { user: by });
  await refreshProgress(env, rec.data.project_id);
  return rec;
}
/** An item's change: done_at follows its status, and progress follows its items. */
export async function updateItem(env: Env, id: string, patch: Record<string, unknown>, by: string | null): Promise<Rec<Item>> {
  const cur = await itemOf(env, id);
  const next = { ...patch };
  if ("project_id" in patch || "stage_id" in patch) await checkStage(env, patch.project_id ?? cur.data.project_id, patch.stage_id ?? cur.data.stage_id);
  if ("status" in patch && patch.status !== cur.data.status) next.done_at = patch.status === "done" ? nowIso() : "";
  const rec = await updateRec<Item>(env.DB, "item", id, next, { user: by });
  if (rec.data.status !== cur.data.status || rec.data.project_id !== cur.data.project_id) {
    await refreshProgress(env, rec.data.project_id);
    if (rec.data.project_id !== cur.data.project_id) await refreshProgress(env, cur.data.project_id);
  }
  return rec;
}
/** An item goes, and its project's progress is worked out again. */
export async function removeItem(env: Env, id: string, by: string | null): Promise<void> {
  const cur = await itemOf(env, id);
  await deleteRec(env.DB, "item", id, { user: by });
  await refreshProgress(env, cur.data.project_id);
}
