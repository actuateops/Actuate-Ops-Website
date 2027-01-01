// The team's updates on board items, at /api/studio/updates/...:
//   GET  /items/:item   the item's updates (newest first), the files attached to them, its
//                       activity from the audit trail in plain words, and the team for @mentions
//   POST /items/:item   a new update: its text, the team members it mentions and attached files
//                       (multipart: "body", "mentions" as a JSON list of user ids, "file" parts;
//                       or JSON { body, mentions } without files)
// Updates are the team's own discussion: posts in the item's one thread of
// kind "item" (made with the first update), each marked internal, so they
// never reach the client portal. Each person mentioned gets a "Needs a
// person" item saying who mentioned them. Files follow the platform's
// rules (saveFile: its types, 15 MB each), with the post as their record.
// Every route checks the Projects module (edit to post).
import { Hono } from "hono";
import type { Rec } from "../../../../../shared/schema.ts";
import { need, type AppEnv } from "../../../../context.ts";
import { audit, createRec, getRec, listAll, updateRec, withNames } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import { saveFile, type FileRow } from "../../../../files.ts";
import { bad, HttpError, uid } from "../../../../http.ts";
import { queueItem } from "../../../../messaging.ts";
import { itemOf, projectOf, studioDef, type Item } from "../../core.ts";
import { teamPeople, type Person } from "../projects/views.ts";
import { activityText } from "./words.ts";
export const updatesApi = new Hono<AppEnv>();
const MAX_BODY = 10_000;
const MAX_FILES = 10;
interface Thread {
  client_id: string;
  project_id: string;
  item_id: string;
  subject: string;
  kind: string;
  last_at?: string;
  last_text?: string;
}
interface Post {
  thread_id: string;
  body: string;
  author_kind: string;
  author_id: string;
  author_name: string;
  internal: boolean;
  files: string[];
  mentions: string[];
}
export interface UpdateView {
  id: string;
  at: string;
  author: Person;
  body: string;
  mentions: Person[];
  files: FileView[];
}
export interface FileView {
  id: string;
  name: string;
  type: string;
  size: number;
  at: string;
  by: string;
  update_id: string;
}
/** The item's own thread (kind "item"), if it has one yet. */
export async function itemThread(env: Env, itemId: string): Promise<Rec<Thread> | null> {
  const row = await env.DB.prepare("SELECT id FROM records WHERE entity = 'thread' AND deleted_at IS NULL AND json_extract(data, '$.kind') = 'item' AND json_extract(data, '$.item_id') = ? ORDER BY created_at LIMIT 1")
    .bind(itemId)
    .first<{ id: string }>();
  return row ? getRec<Thread>(env.DB, row.id, "thread") : null;
}
/** Files kept for these posts, oldest first. */
async function filesOf(env: Env, postIds: string[]): Promise<(FileRow & { created_by: string | null })[]> {
  if (!postIds.length) return [];
  const rows = await env.DB.prepare("SELECT id, r2_key, name, type, size, entity, entity_id, created_at, created_by FROM files WHERE entity = 'post' AND entity_id IN (SELECT value FROM json_each(?)) ORDER BY created_at")
    .bind(JSON.stringify(postIds))
    .all<FileRow & { created_by: string | null }>();
  return rows.results;
}
/** Everything the panel's three tabs show, for one item. */
async function itemUpdates(env: Env, item: Rec<Item>) {
  const people = await teamPeople(env);
  const nameOf = (id: string | null | undefined) => people.find((p) => p.id === id)?.name ?? (id ? "Someone who left the team" : "Studio OS");
  const thread = await itemThread(env, item.id);
  const posts = thread ? await listAll<Post>(env.DB, "post", { parent: thread.id }) : [];
  const files = await filesOf(env, posts.map((p) => p.id));
  const fileView = (f: FileRow & { created_by: string | null }): FileView => ({ id: f.id, name: f.name, type: f.type, size: f.size, at: f.created_at, by: nameOf(f.created_by), update_id: f.entity_id ?? "" });
  const updates: UpdateView[] = posts
    .map((p) => ({
      id: p.id,
      at: p.created_at,
      author: { id: p.data.author_id, name: p.data.author_name || nameOf(p.data.author_id) },
      body: p.data.body ?? "",
      mentions: (p.data.mentions ?? []).map((id) => ({ id, name: nameOf(id) })),
      files: files.filter((f) => f.entity_id === p.id).map(fileView),
    }))
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.id.localeCompare(a.id)));
  const trail = await env.DB.prepare("SELECT id, at, user_id, action, summary FROM audit WHERE entity = 'item' AND entity_id = ? ORDER BY at DESC, id DESC LIMIT 200")
    .bind(item.id)
    .all<{ id: string; at: string; user_id: string | null; action: string; summary: string }>();
  return {
    item: { id: item.id, title: item.data.title },
    updates,
    files: files.map(fileView).reverse(),
    activity: trail.results.map((a) => ({ id: a.id, at: a.at, who: nameOf(a.user_id), text: activityText(a.action, a.summary) })),
    people,
  };
}
updatesApi.get("/items/:item", async (c) => {
  need(c, "projects");
  const item = await itemOf(c.env, c.req.param("item"));
  return c.json(await itemUpdates(c.env, item));
});
/** The update's text, mentions and files from a form or JSON. */
async function readUpdate(req: Request): Promise<{ body: string; mentions: unknown; files: File[] }> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("multipart/form-data")) {
    const form = await req.formData();
    const raw = form.get("mentions");
    let mentions: unknown = [];
    if (typeof raw === "string" && raw.trim()) {
      try {
        mentions = JSON.parse(raw);
      } catch {
        throw bad("Mentions must be a list of people on your team.", "mentions");
      }
    }
    const files = form.getAll("file").filter((f): f is File => typeof f !== "string");
    return { body: String(form.get("body") ?? ""), mentions, files };
  }
  const text = await req.text();
  if (text.length > 100_000) throw new HttpError(413, "That update is too long.");
  let json: { body?: unknown; mentions?: unknown } = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw bad("That update couldn't be read.");
  }
  return { body: typeof json.body === "string" ? json.body : "", mentions: json.mentions ?? [], files: [] };
}
updatesApi.post("/items/:item", async (c) => {
  const u = need(c, "projects", "edit");
  const env = c.env;
  const item = await itemOf(env, c.req.param("item"));
  const input = await readUpdate(c.req.raw);
  const body = input.body.trim();
  if (body.length > MAX_BODY) throw bad(`Keep an update under ${MAX_BODY.toLocaleString("en-IN")} characters.`, "body");
  if (input.files.length > MAX_FILES) throw bad(`Attach ${MAX_FILES} files or fewer to one update.`, "file");
  if (!body && !input.files.length) throw bad("Write an update or attach a file.", "body");
  const people = await teamPeople(env);
  if (!Array.isArray(input.mentions) || input.mentions.some((m) => typeof m !== "string")) throw bad("Mentions must be a list of people on your team.", "mentions");
  const mentions = [...new Set(input.mentions as string[])];
  if (mentions.length > 20) throw bad("Mention 20 people or fewer in one update.", "mentions");
  if (mentions.some((m) => !people.some((p) => p.id === m))) throw bad("Mention people on your team only.", "mentions");
  const project = await projectOf(env, item.data.project_id);
  // The files first, kept for the post that's about to be made: if one is refused, none is kept.
  const postId = uid("pos_");
  const saved: FileRow[] = [];
  try {
    for (const f of input.files) saved.push(await saveFile(env, { name: f.name, type: f.type, bytes: await f.arrayBuffer(), entity: "post", entity_id: postId, by: u.id }));
  } catch (e) {
    for (const f of saved) {
      await env.FILES?.delete(f.r2_key);
      await env.DB.prepare("DELETE FROM files WHERE id = ?").bind(f.id).run();
    }
    throw e;
  }
  let thread = await itemThread(env, item.id);
  if (!thread) {
    const data = await withNames(env.DB, studioDef("thread"), { client_id: project.data.client_id, project_id: project.id, item_id: item.id, subject: item.data.title, kind: "item", channel: "portal", status: "open" });
    thread = await createRec<Thread>(env.DB, "thread", data, { user: u.id, quiet: true });
  }
  const author = people.find((p) => p.id === u.id)?.name ?? u.name ?? "Someone on the team";
  const post = await createRec<Post>(env.DB, "post", { thread_id: thread.id, body, author_kind: "team", author_id: u.id, author_name: author, internal: true, files: saved.map((f) => f.id), mentions }, { user: u.id, id: postId, quiet: true });
  await updateRec(env.DB, "thread", thread.id, { last_at: post.created_at, last_text: (body || `${saved.length} ${saved.length === 1 ? "file" : "files"}`).slice(0, 300) }, { user: u.id, quiet: true });
  const named = mentions.map((m) => people.find((p) => p.id === m)!.name);
  for (const [i, m] of mentions.entries()) {
    if (m === u.id) continue;
    await queueItem(env.DB, {
      kind: "mention",
      title: `${author} mentioned ${named[i]} on "${item.data.title}"`,
      detail: `${project.data.name} (${project.data.client_name ?? "a client"}): ${body ? body.slice(0, 400) : "an update with files"}`,
      entity: "item",
      entity_id: item.id,
      payload: { user: m, by: u.id, post_id: post.id, project_id: project.id },
    });
  }
  const extra = [named.length ? `mentioning ${joinNames(named)}` : "", saved.length ? `with ${saved.length} ${saved.length === 1 ? "file" : "files"}` : ""].filter(Boolean).join(", ");
  await audit(env.DB, u.id, "post", "item", item.id, `${item.data.title}: posted an update${extra ? `, ${extra}` : ""}`);
  const all = await itemUpdates(env, item);
  return c.json({ update: all.updates.find((x) => x.id === post.id), ...all }, 201);
});
const joinNames = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
