// The rules for client messages (threads and posts), in one place. Every
// way a post is written goes through addPost, so the thread's last
// message, its unread count, "Seen by", the "Needs a person" item and the
// client's `reply` notification can't drift apart. Other features (support
// requests, weekly updates, WhatsApp) should call these too, never
// createRec on threads or posts.
//
// - An internal note (`internal: true`) is a team-only post in a client
//   thread. It never changes what the client sees: not the thread's last
//   message or time, not their unread state, and no notification.
// - Every post in a team-only thread (kind "internal" or "item") is internal.
// - A client's post raises team_unread and opens one "Needs a person" item
//   per thread (a second post while it's open doesn't add another).
// - A team reply, or the team marking a thread read, sets team_unread to 0
//   and closes that item. A team reply that isn't internal notifies the
//   client (kind `reply`).
import type { Rec } from "../../../../../shared/schema.ts";
import { createRec, getRec, listAll, updateRec } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import { attachFile, MAX_FILE, saveFile, type FileRow } from "../../../../files.ts";
import { bad, HttpError, nowIso } from "../../../../http.ts";
import { queueItem, resolveQueue } from "../../../../messaging.ts";
import { originOf } from "../../../../settings.ts";
import { contactsOf, type Project } from "../../core.ts";
import { notify } from "../../notify.ts";
export interface Thread {
  client_id: string;
  client_name?: string;
  project_id?: string;
  item_id?: string;
  ticket_id?: string;
  subject: string;
  kind: "client" | "internal" | "item";
  channel: "portal" | "whatsapp";
  status: "open" | "closed";
  last_at: string;
  last_text: string;
  team_unread: number;
  /** { "u:<userId>": iso, "c:<contactId>": iso }: when each person last read the thread. */
  reads: Record<string, string>;
}
export interface Post {
  thread_id: string;
  body: string;
  author_kind: "team" | "client" | "system";
  author_id: string;
  author_name: string;
  internal: boolean;
  files: string[];
  mentions: string[];
}
export interface Author {
  kind: "team" | "client" | "system";
  id: string;
  name: string;
}
export const LIMITS = { subject: 120, body: 5000, files: 20, bytes: 30 * 1024 * 1024 } as const;
/** A thread by id, or null (any other kind of record is null too). */
export const threadOf = (env: Env, id: string) => getRec<Thread>(env.DB, id, "thread");
/** A thread's posts, oldest first. */
export async function postsOf(env: Env, threadId: string): Promise<Rec<Post>[]> {
  const posts = await listAll<Post>(env.DB, "post", { parent: threadId });
  return posts.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}
/** Whether the client may see this thread at all: a client thread of theirs. */
export const clientSees = (t: Rec<Thread>, clientId: string) => t.data.kind === "client" && t.data.client_id === clientId && t.parent_id === clientId;
/** Posts the client may see. */
export const visiblePosts = (posts: Rec<Post>[]) => posts.filter((p) => p.data.internal !== true);
const line = (s: string, n = 280) => s.replace(/\s+/g, " ").trim().slice(0, n);
export const readKey = (a: Pick<Author, "kind" | "id">) => `${a.kind === "client" ? "c" : "u"}:${a.id}`;
/** A subject and a message, checked. */
export function checkText(o: { subject?: unknown; body?: unknown }, needSubject: boolean): { subject: string; body: string } {
  const subject = typeof o.subject === "string" ? o.subject.trim() : "";
  const body = typeof o.body === "string" ? o.body.trim() : "";
  if (needSubject && subject.length < 2) throw bad("Give the topic a short subject, like \"Menu photos for the website\".", "subject");
  if (subject.length > LIMITS.subject) throw bad(`Keep the subject under ${LIMITS.subject} characters.`, "subject");
  if (body.length > LIMITS.body) throw bad(`Keep a message under ${LIMITS.body} characters. Send the rest in another message, or attach it as a file.`, "body");
  return { subject, body };
}
/** The files sent with a message, checked before anything is saved (the type is checked by saveFile). */
export function checkFiles(files: File[]): File[] {
  if (files.length > LIMITS.files) throw bad(`Attach at most ${LIMITS.files} files to one message.`, "files");
  for (const f of files) {
    if (f.size > MAX_FILE) throw new HttpError(413, `${f.name} is larger than 15 MB.`);
    if (f.size === 0) throw bad(`${f.name} is empty.`, "files");
  }
  return files;
}
/** Saves the files for a post (not yet linked to anything, so nothing serves them until the post exists). */
export async function saveFiles(env: Env, files: File[], by: string | null): Promise<FileRow[]> {
  const out: FileRow[] = [];
  for (const f of files) out.push(await saveFile(env, { name: f.name, type: f.type, bytes: await f.arrayBuffer(), entity: "post", entity_id: null, by }));
  return out;
}
/** A project of this client's that a topic can be about (not cancelled), or a 400. */
export async function projectFor(env: Env, clientId: string, projectId: unknown): Promise<Rec<Project> | null> {
  if (projectId === undefined || projectId === null || projectId === "") return null;
  const p = typeof projectId === "string" ? await getRec<Project>(env.DB, projectId, "project") : null;
  if (!p || p.parent_id !== clientId || p.data.client_id !== clientId || p.data.status === "cancelled") throw bad("Pick one of this client's projects, or none.", "project_id");
  return p;
}
/** Starts a topic (with no posts yet: call addPost next). */
export async function startThread(env: Env, o: { client_id: string; client_name: string; subject: string; kind: "client" | "internal"; project?: Rec<Project> | null; channel?: "portal" | "whatsapp" }, by: string | null): Promise<Rec<Thread>> {
  return createRec<Thread>(
    env.DB,
    "thread",
    { client_id: o.client_id, client_name: o.client_name, project_id: o.project?.id ?? "", subject: o.subject, kind: o.kind, channel: o.channel ?? "portal", status: "open", last_at: nowIso(), last_text: "", team_unread: 0, reads: {} },
    { user: by },
  );
}
const QUEUE_OPEN = "SELECT id FROM queue WHERE entity = 'thread' AND entity_id = ? AND status = 'open'";
/** Closes the thread's open "Needs a person" items (the team has replied or read it). */
async function clearQueue(env: Env, threadId: string, by: string | null, outcome: string): Promise<void> {
  const open = await env.DB.prepare(QUEUE_OPEN).bind(threadId).all<{ id: string }>();
  for (const q of open.results) await resolveQueue(env.DB, q.id, by, outcome);
}
/** Who at the client hears about a team reply: the contacts who've written in the thread, or else everyone who can use the portal. */
async function listeners(env: Env, thread: Rec<Thread>, posts: Rec<Post>[]): Promise<string[]> {
  const contacts = (await contactsOf(env, thread.data.client_id)).filter((c) => c.data.status === "active" && c.data.portal === true);
  const wrote = new Set(posts.filter((p) => p.data.author_kind === "client").map((p) => p.data.author_id));
  const inThread = contacts.filter((c) => wrote.has(c.id));
  return (inThread.length ? inThread : contacts).map((c) => c.id);
}
/**
 * Adds a post to a thread and keeps the thread right (see the top of this
 * file). Files are saved first (by the caller, with saveFiles) and linked
 * to the post here.
 */
export async function addPost(env: Env, thread: Rec<Thread>, o: { body: string; author: Author; internal?: boolean; files?: FileRow[] }): Promise<{ post: Rec<Post>; thread: Rec<Thread> }> {
  const files = o.files ?? [];
  if (!o.body && !files.length) throw bad("Write a message or attach a file.", "body");
  if (thread.data.status === "closed" && o.author.kind === "client") throw new HttpError(409, "This topic is closed. Start a new topic, and we'll pick it up from there.");
  const teamOnly = thread.data.kind !== "client";
  const internal = o.author.kind === "team" && (o.internal === true || teamOnly);
  if (o.author.kind !== "team" && teamOnly) throw new HttpError(404, "There's no such topic.");
  const post = await createRec<Post>(
    env.DB,
    "post",
    { thread_id: thread.id, body: o.body, author_kind: o.author.kind, author_id: o.author.id, author_name: o.author.name, internal, files: files.map((f) => f.id), mentions: [] },
    { user: o.author.kind === "team" ? o.author.id : null, quiet: true },
  );
  for (const f of files) await attachFile(env, f.id, "post", post.id);
  const at = post.created_at;
  const reads = { ...(thread.data.reads ?? {}), [readKey(o.author)]: at };
  const patch: Partial<Thread> = { reads };
  // An internal note in a client thread changes nothing the client sees.
  if (!internal || teamOnly) Object.assign(patch, { last_at: at, last_text: line(o.body || `${files.length} ${files.length === 1 ? "file" : "files"}`) });
  if (o.author.kind === "client") patch.team_unread = (thread.data.team_unread ?? 0) + 1;
  else if (o.author.kind === "team") patch.team_unread = 0;
  const next = await updateRec<Thread>(env.DB, "thread", thread.id, patch, { quiet: true });
  if (o.author.kind === "client") {
    const open = await env.DB.prepare(QUEUE_OPEN).bind(thread.id).first<{ id: string }>();
    if (!open)
      await queueItem(env.DB, {
        kind: "follow_up",
        title: `${o.author.name} (${thread.data.client_name || "a client"}) wrote about "${line(thread.data.subject, 80)}"`,
        detail: `"${line(o.body, 600) || `Sent ${files.length} ${files.length === 1 ? "file" : "files"}.`}" Reply in Client messages; replying or marking it read clears this.`,
        entity: "thread",
        entity_id: thread.id,
      });
  } else if (o.author.kind === "team") {
    await clearQueue(env, thread.id, o.author.id, internal ? "A team note was added" : "Replied in Client messages");
    if (!internal) {
      const posts = await postsOf(env, thread.id);
      await notify(env, {
        client_id: thread.data.client_id,
        to: await listeners(env, thread, posts),
        kind: "reply",
        subject: `New reply: ${line(thread.data.subject, 100)}`,
        text: `${o.author.name} replied: ${line(o.body, 600) || `sent ${files.length} ${files.length === 1 ? "file" : "files"}`}`,
        link: `${await originOf(env)}/p/studio/messages/${thread.id}`,
        entity: "thread",
        entity_id: thread.id,
      });
    }
  }
  return { post, thread: next };
}
/** Marks a thread read by this person; for the team it also resets the unread count and clears the "Needs a person" item. */
export async function markRead(env: Env, thread: Rec<Thread>, who: Pick<Author, "kind" | "id">): Promise<Rec<Thread>> {
  const patch: Partial<Thread> = { reads: { ...(thread.data.reads ?? {}), [readKey(who)]: nowIso() } };
  if (who.kind === "team") patch.team_unread = 0;
  const next = await updateRec<Thread>(env.DB, "thread", thread.id, patch, { quiet: true });
  if (who.kind === "team") await clearQueue(env, thread.id, who.id, "Read in Client messages");
  return next;
}
/** Closes or reopens a topic (the team only). */
export async function setStatus(env: Env, thread: Rec<Thread>, status: "open" | "closed", by: string): Promise<Rec<Thread>> {
  return updateRec<Thread>(env.DB, "thread", thread.id, { status }, { user: by });
}
/** Whether this person has read everything others wrote (an unread dot when not). */
export function unreadFor(t: Rec<Thread>, who: Pick<Author, "kind" | "id">): boolean {
  const read = t.data.reads?.[readKey(who)];
  return !!t.data.last_at && (!read || read < t.data.last_at);
}
/** Who has seen the latest post, from `reads`: everyone who read it after it was written, but not its author. */
export function seenBy(t: Rec<Thread>, last: Rec<Post> | undefined, names: (key: string) => string | null): { key: string; name: string; at: string }[] {
  if (!last) return [];
  const author = readKey({ kind: last.data.author_kind, id: last.data.author_id });
  return Object.entries(t.data.reads ?? {})
    .filter(([k, at]) => k !== author && at >= last.created_at)
    .map(([key, at]) => ({ key, name: names(key) ?? "", at }))
    .filter((x) => x.name)
    .sort((a, b) => a.at.localeCompare(b.at));
}
