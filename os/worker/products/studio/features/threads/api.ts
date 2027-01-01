// The team's client messages, at /api/studio/threads/ (module "threads"):
//   GET  /                 the inbox across clients (or ?client=<id>): unread first, then newest, with unread counts
//   GET  /:id              one thread: every post (internal notes marked), "Seen by" and the client's contacts
//   POST /                 a new topic { client_id, subject, body, project_id?, team_only? } with files
//   POST /:id/posts        a reply { body, internal? } with files; internal: true is a team-only note
//   POST /:id/read         marks it read: "Seen by", and the unread count back to 0
//   POST /:id/close        closes the topic; POST /:id/reopen opens it again
// Reading needs view on Client messages; writing needs edit. Posts go
// through rules.ts, never createRec (unread counts, notifications).
import { Hono } from "hono";
import type { Rec } from "../../../../../shared/schema.ts";
import { need, type AppEnv, type Ctx } from "../../../../context.ts";
import { listAll } from "../../../../db.ts";
import { bad, HttpError } from "../../../../http.ts";
import { clientOf, contactsOf } from "../../core.ts";
import { readMessage } from "./input.ts";
import { addPost, checkText, markRead, postsOf, projectFor, saveFiles, seenBy, setStatus, startThread, threadOf, type Thread } from "./rules.ts";
import { filesOf, projectNames, readerNames, teamPost, teamThread } from "./views.ts";
export const threadsApi = new Hono<AppEnv>();
/** A client or team-only thread (item threads belong to the item's side panel). */
async function loadThread(c: Ctx): Promise<Rec<Thread>> {
  const t = await threadOf(c.env, c.req.param("id") ?? "");
  if (!t || t.data.kind === "item") throw new HttpError(404, "That conversation doesn't exist, or it was deleted.");
  return t;
}
threadsApi.get("/", async (c) => {
  const u = need(c, "threads");
  const client = c.req.query("client") || null;
  const all = (await listAll<Thread>(c.env.DB, "thread", { parent: client, sort: "-start", limit: 500 })).filter((t) => t.data.kind !== "item");
  const projects = await projectNames(c.env, all.map((t) => t.data.project_id ?? ""));
  const rows = all.map((t) => teamThread(t, u.id, projects));
  // Unread first (most unread posts first), then the newest.
  rows.sort((a, b) => Number(b.team_unread > 0) - Number(a.team_unread > 0) || b.last_at.localeCompare(a.last_at));
  const clients = new Map<string, { id: string; name: string; unread: number; threads: number }>();
  for (const r of rows) {
    const x = clients.get(r.client_id) ?? { id: r.client_id, name: r.client_name, unread: 0, threads: 0 };
    x.unread += r.team_unread;
    x.threads += 1;
    clients.set(r.client_id, x);
  }
  return c.json({ threads: rows, unread: rows.reduce((n, r) => n + r.team_unread, 0), clients: [...clients.values()].sort((a, b) => a.name.localeCompare(b.name)) });
});
threadsApi.get("/:id", async (c) => {
  const u = need(c, "threads");
  const t = await loadThread(c);
  const [posts, projects, names, contacts] = await Promise.all([postsOf(c.env, t.id), projectNames(c.env, [t.data.project_id ?? ""]), readerNames(c.env, t.data.client_id), contactsOf(c.env, t.data.client_id)]);
  const files = await filesOf(c.env, posts.flatMap((p) => p.data.files ?? []));
  const lastShared = [...posts].reverse().find((p) => !p.data.internal) ?? posts[posts.length - 1];
  return c.json({
    thread: teamThread(t, u.id, projects),
    posts: posts.map((p) => teamPost(p, u.id, files)),
    // Who has seen the last post the client can see (or the last note in a team-only thread).
    seen_by: seenBy(t, lastShared, names).map((s) => ({ name: s.name, at: s.at, client: s.key.startsWith("c:") })),
    seen_post: lastShared?.id ?? null,
    contacts: contacts.filter((x) => x.data.portal === true).map((x) => ({ id: x.id, name: x.data.name })),
  });
});
threadsApi.post("/", async (c) => {
  const u = need(c, "threads", "edit");
  const { fields, files } = await readMessage(c);
  const clientId = typeof fields.client_id === "string" ? fields.client_id : "";
  if (!clientId) throw bad("Pick the client this topic is with.", "client_id");
  const client = await clientOf(c.env, clientId).catch(() => {
    throw bad("Pick the client this topic is with.", "client_id");
  });
  const { subject, body } = checkText(fields, true);
  if (!body && !files.length) throw bad("Write the first message, or attach a file.", "body");
  const project = await projectFor(c.env, client.id, fields.project_id);
  const saved = await saveFiles(c.env, files, u.id);
  const thread = await startThread(c.env, { client_id: client.id, client_name: client.data.name, subject, project, kind: fields.team_only === true ? "internal" : "client" }, u.id);
  const r = await addPost(c.env, thread, { body, author: { kind: "team", id: u.id, name: u.name }, files: saved });
  return c.json({ thread: teamThread(r.thread, u.id, await projectNames(c.env, [project?.id ?? ""])) }, 201);
});
threadsApi.post("/:id/posts", async (c) => {
  const u = need(c, "threads", "edit");
  const t = await loadThread(c);
  const { fields, files } = await readMessage(c);
  const { body } = checkText(fields, false);
  const saved = await saveFiles(c.env, files, u.id);
  const r = await addPost(c.env, t, { body, author: { kind: "team", id: u.id, name: u.name }, internal: fields.internal === true, files: saved });
  return c.json({ post: teamPost(r.post, u.id, await filesOf(c.env, r.post.data.files)) }, 201);
});
threadsApi.post("/:id/read", async (c) => {
  const u = need(c, "threads");
  const t = await markRead(c.env, await loadThread(c), { kind: "team", id: u.id });
  return c.json({ ok: true, team_unread: t.data.team_unread });
});
for (const [path, status] of [["close", "closed"], ["reopen", "open"]] as const)
  threadsApi.post(`/:id/${path}`, async (c) => {
    const u = need(c, "threads", "edit");
    const t = await setStatus(c.env, await loadThread(c), status, u.id);
    return c.json({ ok: true, status: t.data.status });
  });
