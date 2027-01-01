// What each side sees of threads and posts, field by field (allow-lists:
// nothing here passes a record's data on). The team sees internal notes,
// marked; the portal's views never get an internal post, a team-only
// thread, a user id or a team member's contact details.
import { optionLabel, type Rec } from "../../../../../shared/schema.ts";
import { THREAD_STATUSES } from "../../../../../shared/products/studio/entities/threads.ts";
import { getSetting, listRecs } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import { contactsOf, type Project } from "../../core.ts";
import { seenBy, unreadFor, visiblePosts, type Author, type Post, type Thread } from "./rules.ts";
export interface FileView {
  id: string;
  name: string;
  type: string;
  size: number;
}
/** The stored files behind these ids (names, types and sizes only). */
export async function filesOf(env: Env, ids: string[]): Promise<Map<string, FileView>> {
  if (!ids.length) return new Map();
  const rows = await env.DB.prepare("SELECT id, name, type, size FROM files WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all<FileView>();
  return new Map(rows.results.map((r) => [r.id, { id: r.id, name: r.name, type: r.type, size: r.size }]));
}
/** The projects threads are about, by id (names only). */
export async function projectNames(env: Env, ids: string[]): Promise<Map<string, string>> {
  const want = [...new Set(ids.filter(Boolean))];
  if (!want.length) return new Map();
  const { items } = await listRecs<Project>(env.DB, "project", { ids: want, limit: want.length });
  return new Map(items.map((p) => [p.id, p.data.name]));
}
/** The team's names by user id. */
export async function userNames(env: Env): Promise<Map<string, string>> {
  const rows = await env.DB.prepare("SELECT id, name FROM users").all<{ id: string; name: string }>();
  return new Map(rows.results.map((r) => [r.id, r.name]));
}
/** "u:<id>" and "c:<id>" keys to names: the team, and this client's contacts. */
export async function readerNames(env: Env, clientId: string): Promise<(key: string) => string | null> {
  const [users, contacts] = await Promise.all([userNames(env), contactsOf(env, clientId, { all: true })]);
  const byContact = new Map(contacts.map((c) => [c.id, c.data.name]));
  return (key) => (key.startsWith("u:") ? users.get(key.slice(2)) ?? null : key.startsWith("c:") ? byContact.get(key.slice(2)) ?? null : null);
}
const statusLabel = (s: string) => optionLabel(THREAD_STATUSES, s);
/** A thread in the team's inbox. */
export const teamThread = (t: Rec<Thread>, me: string, projects: Map<string, string>) => ({
  id: t.id,
  subject: t.data.subject,
  client_id: t.data.client_id,
  client_name: t.data.client_name ?? "",
  project_id: t.data.project_id || null,
  project_name: (t.data.project_id && projects.get(t.data.project_id)) || null,
  kind: t.data.kind,
  team_only: t.data.kind !== "client",
  channel: t.data.channel,
  status: t.data.status,
  status_label: statusLabel(t.data.status),
  last_at: t.data.last_at || t.created_at,
  last_text: t.data.last_text ?? "",
  team_unread: t.data.team_unread ?? 0,
  unread: (t.data.team_unread ?? 0) > 0 || unreadFor(t, { kind: "team", id: me }),
});
/** A post as the team sees it (internal notes included and marked). */
export const teamPost = (p: Rec<Post>, me: string, files: Map<string, FileView>) => ({
  id: p.id,
  body: p.data.body ?? "",
  at: p.created_at,
  from: p.data.author_kind,
  name: p.data.author_name || (p.data.author_kind === "system" ? "Studio OS" : ""),
  internal: p.data.internal === true,
  mine: p.data.author_kind === "team" && p.data.author_id === me,
  files: (p.data.files ?? []).map((id) => files.get(id)).filter((f): f is FileView => !!f),
});
/** A client thread in the portal's list. */
export const portalThread = (t: Rec<Thread>, who: Pick<Author, "kind" | "id">, projects: Map<string, string>) => ({
  id: t.id,
  subject: t.data.subject,
  project_name: (t.data.project_id && projects.get(t.data.project_id)) || null,
  status: t.data.status,
  status_label: statusLabel(t.data.status),
  last_at: t.data.last_at || t.created_at,
  last_text: t.data.last_text ?? "",
  unread: unreadFor(t, who),
});
/** A post as the client sees it: who wrote it by name, never ids. Internal posts must be filtered out first. */
export const portalPost = (p: Rec<Post>, contactId: string, files: Map<string, FileView>) => ({
  id: p.id,
  body: p.data.body ?? "",
  at: p.created_at,
  from: p.data.author_kind === "client" ? "client" : "team",
  name: p.data.author_name || "",
  mine: p.data.author_kind === "client" && p.data.author_id === contactId,
  files: (p.data.files ?? []).map((id) => files.get(id)).filter((f): f is FileView => !!f),
});
/** A whole thread for the portal: only posts the client may see, and who on the team has seen the latest. */
export async function portalConversation(env: Env, t: Rec<Thread>, posts: Rec<Post>[], contactId: string, projects: Map<string, string>) {
  const shown = visiblePosts(posts);
  const files = await filesOf(env, shown.flatMap((p) => p.data.files ?? []));
  const names = await readerNames(env, t.data.client_id);
  // The team's reads only: the client's colleagues' aren't theirs to track.
  const seen = seenBy(t, shown[shown.length - 1], (k) => (k.startsWith("u:") ? names(k) : null)).map((s) => ({ name: s.name.split(" ")[0]!, at: s.at }));
  return { thread: portalThread(t, { kind: "client", id: contactId }, projects), posts: shown.map((p) => portalPost(p, contactId, files)), seen_by: seen };
}
/** The promised reply time from Settings, if one is set ("We reply within one working day"). */
export async function replyTime(env: Env): Promise<string | null> {
  const s = await getSetting<Record<string, unknown>>(env.DB, "studio", {});
  const v = typeof s?.reply_time === "string" ? s.reply_time.trim() : "";
  return v ? v.slice(0, 200) : null;
}
