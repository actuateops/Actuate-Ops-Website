// Client messages in the portal, at /api/public/studio/portal/threads/
// (plain routes: each starts with portalSession):
//   GET  /             the client's topics (client threads only), newest first, with an unread dot each
//   GET  /:id          one topic: posts the client may see (never internal notes) and who on our team has seen the latest
//   POST /             a new topic { subject, body, project_id? } with files
//   POST /:id/posts    a reply { body } with files
//   POST /:id/read     marks it read for this contact
// Another client's topic, a team-only one and an item's updates are all a
// 404. Writes are refused in previews, limited per contact (portalLimit)
// and record the contact as the author.
import { Hono } from "hono";
import type { Rec } from "../../../../../shared/schema.ts";
import type { AppEnv, Ctx } from "../../../../context.ts";
import { listAll } from "../../../../db.ts";
import { HttpError } from "../../../../http.ts";
import { projectsOf } from "../../core.ts";
import { authorOf, portalAudit, portalJson, portalLimit, portalSession, type PortalSession } from "../../portal/session.ts";
import { readMessage } from "./input.ts";
import { addPost, checkText, clientSees, markRead, postsOf, projectFor, saveFiles, startThread, threadOf, type Thread } from "./rules.ts";
import { portalConversation, portalThread, projectNames, replyTime } from "./views.ts";
export const threadsPortal = new Hono<AppEnv>();
const NOT_HERE = "There's no such topic in your portal.";
async function mine(c: Ctx, s: PortalSession): Promise<Rec<Thread>> {
  const t = await threadOf(c.env, c.req.param("id") ?? "");
  if (!t || !clientSees(t, s.client.id)) throw new HttpError(404, NOT_HERE);
  return t;
}
/** The client's client threads, newest first. */
export const clientThreads = async (c: Pick<Ctx, "env">, s: PortalSession) => (await listAll<Thread>(c.env.DB, "thread", { parent: s.client.id, sort: "-start", limit: 500 })).filter((t) => clientSees(t, s.client.id));
threadsPortal.get("/", async (c) => {
  const s = await portalSession(c);
  const threads = await clientThreads(c, s);
  const [projects, mineAll, promise] = await Promise.all([projectNames(c.env, threads.map((t) => t.data.project_id ?? "")), projectsOf(c.env, s.client.id), replyTime(c.env)]);
  const who = { kind: "client" as const, id: s.contact.id };
  return portalJson(c, {
    threads: threads.map((t) => portalThread(t, who, projects)),
    reply_time: promise,
    // For "Start a new topic": what it can be about.
    projects: mineAll.filter((p) => p.data.status !== "cancelled").map((p) => ({ id: p.id, name: p.data.name })),
  });
});
threadsPortal.get("/:id", async (c) => {
  const s = await portalSession(c);
  const t = await mine(c, s);
  const [posts, projects] = await Promise.all([postsOf(c.env, t.id), projectNames(c.env, [t.data.project_id ?? ""])]);
  return portalJson(c, { ...(await portalConversation(c.env, t, posts, s.contact.id, projects)), reply_time: await replyTime(c.env) });
});
threadsPortal.post("/", async (c) => {
  const s = await portalSession(c, { write: true });
  await portalLimit(c, s, "post");
  const { fields, files } = await readMessage(c);
  const { subject, body } = checkText(fields, true);
  if (!body && !files.length) throw new HttpError(400, "Write your message, or attach a file.");
  const project = await projectFor(c.env, s.client.id, fields.project_id);
  if (files.length) await portalLimit(c, s, "upload");
  const saved = await saveFiles(c.env, files, null);
  const thread = await startThread(c.env, { client_id: s.client.id, client_name: s.client.data.name, subject, project, kind: "client" }, null);
  const r = await addPost(c.env, thread, { body, author: authorOf(s), files: saved });
  await portalAudit(c.env, s, `${s.contact.data.name} started a topic: ${subject}`);
  return portalJson(c, { thread: portalThread(r.thread, { kind: "client", id: s.contact.id }, await projectNames(c.env, [project?.id ?? ""])) }, 201);
});
threadsPortal.post("/:id/posts", async (c) => {
  const s = await portalSession(c, { write: true });
  const t = await mine(c, s);
  await portalLimit(c, s, "post");
  const { fields, files } = await readMessage(c);
  const { body } = checkText(fields, false);
  if (files.length) await portalLimit(c, s, "upload");
  const saved = await saveFiles(c.env, files, null);
  await addPost(c.env, t, { body, author: authorOf(s), files: saved });
  return portalJson(c, { ok: true }, 201);
});
threadsPortal.post("/:id/read", async (c) => {
  const s = await portalSession(c, { write: true });
  const t = await mine(c, s);
  await markRead(c.env, t, { kind: "client", id: s.contact.id });
  return portalJson(c, { ok: true });
});
