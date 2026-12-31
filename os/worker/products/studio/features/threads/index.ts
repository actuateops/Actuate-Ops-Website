// Client messages (module "threads"): one channel on record between the
// team and each client. Topics per client, optionally about a project; both
// sides start topics and reply with files; the team adds team-only notes.
// The team API is ./api.ts, the portal's ./portal.ts, the rules ./rules.ts.
// It feeds the portal's "Needs you" (our replies the contact hasn't read)
// and says which stored files the portal may serve (files on a post the
// client can see, in their own client thread).
import type { Env } from "../../../../env.ts";
import type { FileRow } from "../../../../files.ts";
import { getRec } from "../../../../db.ts";
import type { NeedsYouItem, StudioFeature } from "../../kit.ts";
import type { PortalSession } from "../../portal/session.ts";
import { threadsApi } from "./api.ts";
import { clientThreads, threadsPortal } from "./portal.ts";
import { clientSees, postsOf, unreadFor, visiblePosts, type Post, type Thread } from "./rules.ts";
import { seedThreads } from "./seed.ts";
/** Our replies the contact hasn't read yet, one per topic. */
async function needsYou(env: Env, s: PortalSession): Promise<NeedsYouItem[]> {
  const who = { kind: "client" as const, id: s.contact.id };
  const out: NeedsYouItem[] = [];
  for (const t of await clientThreads({ env }, s)) {
    if (t.data.status !== "open" || !unreadFor(t, who)) continue;
    const last = visiblePosts(await postsOf(env, t.id)).pop();
    if (!last || last.data.author_kind !== "team") continue;
    out.push({
      id: `reply:${t.id}`,
      kind: "Reply",
      title: t.data.subject,
      detail: `${last.data.author_name.split(" ")[0]} replied: ${(last.data.body || "sent a file").replace(/\s+/g, " ").slice(0, 140)}`,
      due: null,
      action: { label: "Read and reply", to: `/p/studio/messages/${t.id}` },
    });
  }
  return out;
}
/** A file the portal may serve: on a post the client can see, in one of their own client threads. */
async function portalFile(env: Env, s: PortalSession, file: FileRow): Promise<boolean> {
  if (file.entity !== "post" || !file.entity_id) return false;
  const post = await getRec<Post>(env.DB, file.entity_id, "post");
  if (!post || post.data.internal === true || !(post.data.files ?? []).includes(file.id)) return false;
  const thread = await getRec<Thread>(env.DB, post.data.thread_id, "thread");
  return !!thread && thread.id === post.parent_id && clientSees(thread, s.client.id);
}
export const threadsFeature: StudioFeature = {
  id: "threads",
  api: threadsApi,
  portal: threadsPortal,
  seed: seedThreads,
  search: ["thread"],
  needsYou,
  portalFile,
};
