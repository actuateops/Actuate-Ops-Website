// The team's project API, at /api/studio/projects/...:
//   GET    /                          every project, for the Projects board
//   PATCH  /:id                       a project's name, status, dates, lead, summary (fee with Billing)
//   GET    /:id/board                 one project's board in one call: project, client, stages, items, team, rights
//   POST   /:id/items                 a new item
//   PATCH  /:id/items/:item           an item's change (status, owner, dates, priority, show to client, stage...)
//   DELETE /:id/items/:item           an item goes
//   POST   /:id/items/bulk            the same change to several items, or deleting them
//   POST   /:id/stages                a new stage
//   PATCH  /:id/stages/:stage         a stage's name, colour or whether the client sees it
//   POST   /:id/stages/order          the stages' order
//   DELETE /:id/stages/:stage         an empty stage goes
// Items and stages are written through core.ts's rules, so progress,
// done_at and the stage checks always hold. Every route checks the
// Projects module (edit to change anything); fees need Billing.
import { Hono } from "hono";
import type { Rec } from "../../../../../shared/schema.ts";
import { can, need, todayOf, type AppEnv } from "../../../../context.ts";
import { audit, getRec, listAll, updateRec, withNames } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import { bad, body, notFound } from "../../../../http.ts";
import { clientOf, createItem, createStage, itemOf, itemsOf, projectOf, refreshProgress, removeItem, removeStage, stagesOf, studioDef, updateItem, type Item, type Project, type Stage } from "../../core.ts";
import { itemView, nextDue, projectView, rightsOf, stageView, teamPeople, currentStage } from "./views.ts";
export const projectsApi = new Hono<AppEnv>();
const ITEM_KEYS = ["title", "status", "priority", "owner", "start", "due", "show_client", "description", "internal_note", "stage_id", "order"] as const;
const BULK_KEYS = ["status", "owner", "priority", "stage_id", "show_client"] as const;
const PROJECT_KEYS = ["name", "status", "service", "billing", "start", "due", "lead", "summary", "internal_note"] as const;
const STAGE_KEYS = ["name", "colour", "client_visible"] as const;
/** Only these keys of the input (anything else, protected fields included, is ignored). */
function pick(input: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in input) out[k] = input[k];
  return out;
}
/** The item, if it's on this project (anything else is a 404). */
async function itemOn(env: Env, projectId: string, itemId: string): Promise<Rec<Item>> {
  const it = await itemOf(env, itemId);
  if (it.data.project_id !== projectId) throw notFound("Item");
  return it;
}
async function stageOn(env: Env, projectId: string, stageId: string): Promise<Rec<Stage>> {
  const st = await getRec<Stage>(env.DB, stageId, "stage");
  if (!st || st.data.project_id !== projectId) throw notFound("Stage");
  return st;
}
/** The next order number at the end of a stage. */
async function endOf(env: Env, projectId: string, stageId: string): Promise<number> {
  const row = await env.DB.prepare("SELECT COALESCE(MAX(CAST(json_extract(data, '$.order') AS INTEGER)), -1) AS n FROM records WHERE entity = 'item' AND parent_id = ? AND ref_id = ? AND deleted_at IS NULL")
    .bind(projectId, stageId)
    .first<{ n: number }>();
  return Math.min(100_000, (row?.n ?? -1) + 1);
}
const progressNow = async (env: Env, id: string) => (await projectOf(env, id)).data.progress ?? 0;
// ---------- Every project ----------
projectsApi.get("/", async (c) => {
  need(c, "projects");
  const projects = await listAll<Project>(c.env.DB, "project", { sort: "title" });
  const clients = await listAll<{ name: string; colour: string; status: string }>(c.env.DB, "client", { ids: [...new Set(projects.map((p) => p.data.client_id))] });
  const byId = new Map(clients.map((x) => [x.id, x]));
  // Next due dates from the items, in one query (no per-project calls).
  const rows = await c.env.DB.prepare("SELECT parent_id, status, day FROM records WHERE entity = 'item' AND deleted_at IS NULL").all<{ parent_id: string; status: string; day: string | null }>();
  const due = new Map<string, { status: string; due: string }[]>();
  for (const r of rows.results) due.set(r.parent_id, [...(due.get(r.parent_id) ?? []), { status: r.status, due: r.day ?? "" }]);
  return c.json({
    projects: projects.map((p) => {
      const cl = byId.get(p.data.client_id);
      return { ...projectView(c, p), client_name: cl?.data.name ?? p.data.client_name, client_colour: cl?.data.colour ?? "grey", next_due: nextDue(due.get(p.id) ?? []), items: (due.get(p.id) ?? []).length };
    }),
    people: await teamPeople(c.env),
    rights: rightsOf(c),
    today: todayOf(c.env),
  });
});
projectsApi.patch("/:id", async (c) => {
  const u = need(c, "projects", "edit");
  const id = c.req.param("id");
  await projectOf(c.env, id);
  const input = await body(c.req.raw, 50_000);
  const patch = pick(input, PROJECT_KEYS);
  if ("fee" in input && can(c, "billing", "edit")) patch.fee = input.fee;
  if ("name" in patch && !String(patch.name ?? "").trim()) throw bad("Give the project a name.", "name");
  if (!Object.keys(patch).length) throw bad("There's nothing to change.");
  const rec = await updateRec<Project>(c.env.DB, "project", id, patch, { user: u.id, today: todayOf(c.env) });
  return c.json({ project: projectView(c, rec) });
});
// ---------- One project's board ----------
projectsApi.get("/:id/board", async (c) => {
  need(c, "projects");
  const id = c.req.param("id");
  const project = await projectOf(c.env, id);
  const client = await clientOf(c.env, project.data.client_id);
  const [stages, items] = await Promise.all([stagesOf(c.env, id), itemsOf(c.env, id)]);
  const stageList = stages.map(stageView);
  const itemList = items.map(itemView);
  return c.json({
    project: projectView(c, project),
    client: { id: client.id, name: client.data.name, colour: client.data.colour, status: client.data.status },
    stages: stageList,
    items: itemList,
    current_stage: currentStage(stageList, itemList)?.id ?? null,
    next_due: nextDue(itemList),
    people: await teamPeople(c.env),
    rights: rightsOf(c),
    today: todayOf(c.env),
  });
});
// ---------- Items ----------
projectsApi.post("/:id/items", async (c) => {
  const u = need(c, "projects", "edit");
  const id = c.req.param("id");
  await projectOf(c.env, id);
  const input = pick(await body(c.req.raw, 50_000), ITEM_KEYS);
  if (!String(input.title ?? "").trim()) throw bad("Give the item a title.", "title");
  const stageId = String(input.stage_id ?? "");
  await stageOn(c.env, id, stageId).catch(() => {
    throw bad("Choose a stage on this project.", "stage_id");
  });
  const data = await withNames(c.env.DB, studioDef("item"), { order: await endOf(c.env, id, stageId), ...input, project_id: id });
  const rec = await createItem(c.env, data, u.id);
  return c.json({ item: itemView(rec), progress: await progressNow(c.env, id) }, 201);
});
projectsApi.post("/:id/items/bulk", async (c) => {
  const u = need(c, "projects", "edit");
  const id = c.req.param("id");
  await projectOf(c.env, id);
  const input = await body<{ ids?: unknown; patch?: Record<string, unknown>; remove?: boolean }>(c.req.raw, 100_000);
  const ids = Array.isArray(input.ids) ? [...new Set(input.ids.filter((x): x is string => typeof x === "string"))] : [];
  if (!ids.length) throw bad("Choose at least one item.", "ids");
  if (ids.length > 500) throw bad("Change 500 items or fewer at a time.", "ids");
  const found = await listAll<Item>(c.env.DB, "item", { parent: id, ids });
  if (found.length !== ids.length) throw bad("Some of these items aren't on this project any more. Refresh the board and try again.", "ids");
  if (input.remove === true) {
    for (const itemId of ids) await removeItem(c.env, itemId, u.id);
    return c.json({ removed: ids, items: [], progress: await progressNow(c.env, id) });
  }
  const patch = pick(input.patch ?? {}, BULK_KEYS);
  if (!Object.keys(patch).length) throw bad("There's nothing to change.");
  if ("stage_id" in patch) await stageOn(c.env, id, String(patch.stage_id ?? "")).catch(() => {
    throw bad("Choose a stage on this project.", "stage_id");
  });
  // Moved items go to the end of their new stage, in the order they were in.
  let end = "stage_id" in patch ? await endOf(c.env, id, String(patch.stage_id)) : 0;
  const order = new Map(found.map((r) => [r.id, r]));
  const out: Rec<Item>[] = [];
  for (const itemId of ids) {
    const cur = order.get(itemId)!;
    const p = { ...patch };
    if ("stage_id" in patch && cur.data.stage_id !== patch.stage_id) p.order = Math.min(100_000, end++);
    out.push(await updateItem(c.env, itemId, p, u.id));
  }
  return c.json({ items: out.map(itemView), progress: await progressNow(c.env, id) });
});
projectsApi.patch("/:id/items/:item", async (c) => {
  const u = need(c, "projects", "edit");
  const id = c.req.param("id");
  const cur = await itemOn(c.env, id, c.req.param("item"));
  const patch = pick(await body(c.req.raw, 50_000), ITEM_KEYS);
  if ("title" in patch && !String(patch.title ?? "").trim()) throw bad("Give the item a title.", "title");
  if (!Object.keys(patch).length) throw bad("There's nothing to change.");
  if ("stage_id" in patch && patch.stage_id !== cur.data.stage_id && !("order" in patch)) patch.order = await endOf(c.env, id, String(patch.stage_id ?? ""));
  const rec = await updateItem(c.env, cur.id, patch, u.id);
  return c.json({ item: itemView(rec), progress: await progressNow(c.env, id) });
});
projectsApi.delete("/:id/items/:item", async (c) => {
  const u = need(c, "projects", "edit");
  const id = c.req.param("id");
  const cur = await itemOn(c.env, id, c.req.param("item"));
  await removeItem(c.env, cur.id, u.id);
  return c.json({ ok: true, progress: await progressNow(c.env, id) });
});
// ---------- Stages ----------
projectsApi.post("/:id/stages", async (c) => {
  const u = need(c, "projects", "edit");
  const id = c.req.param("id");
  await projectOf(c.env, id);
  const input = pick(await body(c.req.raw, 20_000), STAGE_KEYS);
  if (!String(input.name ?? "").trim()) throw bad("Give the stage a name.", "name");
  const stages = await stagesOf(c.env, id);
  if (stages.length >= 50) throw bad("A project can have 50 stages at most.");
  const order = stages.reduce((n, s) => Math.max(n, s.data.order ?? 0), -1) + 1;
  const rec = await createStage(c.env, { ...input, project_id: id, order: Math.min(10_000, order) }, u.id);
  return c.json({ stage: stageView(rec) }, 201);
});
projectsApi.post("/:id/stages/order", async (c) => {
  const u = need(c, "projects", "edit");
  const id = c.req.param("id");
  await projectOf(c.env, id);
  const { ids } = await body<{ ids?: unknown }>(c.req.raw, 20_000);
  const stages = await stagesOf(c.env, id);
  const want = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
  const have = new Set(stages.map((s) => s.id));
  if (want.length !== have.size || new Set(want).size !== want.length || want.some((x) => !have.has(x))) throw bad("List every stage of this project once, in the new order.", "ids");
  for (const [i, sid] of want.entries()) {
    const st = stages.find((s) => s.id === sid)!;
    if ((st.data.order ?? 0) !== i) await updateRec(c.env.DB, "stage", sid, { order: i }, { user: u.id, quiet: true });
  }
  await audit(c.env.DB, u.id, "update", "project", id, `Stages reordered: ${want.map((sid) => stages.find((s) => s.id === sid)!.title).join(", ")}`);
  return c.json({ stages: (await stagesOf(c.env, id)).map(stageView) });
});
projectsApi.patch("/:id/stages/:stage", async (c) => {
  const u = need(c, "projects", "edit");
  const id = c.req.param("id");
  const st = await stageOn(c.env, id, c.req.param("stage"));
  const patch = pick(await body(c.req.raw, 20_000), STAGE_KEYS);
  if ("name" in patch && !String(patch.name ?? "").trim()) throw bad("Give the stage a name.", "name");
  if (!Object.keys(patch).length) throw bad("There's nothing to change.");
  const rec = await updateRec<Stage>(c.env.DB, "stage", st.id, patch, { user: u.id });
  return c.json({ stage: stageView(rec) });
});
projectsApi.delete("/:id/stages/:stage", async (c) => {
  const u = need(c, "projects", "edit");
  const id = c.req.param("id");
  const st = await stageOn(c.env, id, c.req.param("stage"));
  await removeStage(c.env, st.id, u.id);
  // Progress doesn't change (only empty stages go), but say it anyway for the page.
  return c.json({ ok: true, progress: await refreshProgress(c.env, id) });
});
