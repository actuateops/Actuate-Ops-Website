// Helpers for the client portal's tests: links from the team's API, a
// contact signed in to the portal in their own browser, internal data
// marked INTERNAL-ONLY on every kind of record, and the list of portal GET
// routes the security test crawls. Each later feature adds its routes to
// PORTAL_GETS (what a contact opens) and PORTAL_FOREIGN (another client's
// records, which must be 404), and its internal data to addInternal.
import worker from "../../worker/index.ts";
import type { Env } from "../../worker/env.ts";
import type { Rec } from "../../shared/schema.ts";
import { browser, type Res } from "../harness.ts";
import type { Contact, Item, Project, Stage } from "../../worker/products/studio/core.ts";
import { all, findClient, findContact, must, type Browser } from "./helpers.ts";
export const PORTAL = "/api/public/studio/portal";
export const MARK = "INTERNAL-ONLY";
let n = 0;
/** A new made-up address for each call (TEST-NET), so per-address limits don't add up across a file. */
export const ip = () => `198.51.${100 + Math.floor(n / 250)}.${(n++ % 250) + 1}`;
/** A contact's portal link, from the team's "Copy portal link". */
export async function linkFor(team: Browser, contactId: string): Promise<{ link: string; token: string; expires: string }> {
  const r = must(await team.post<{ link: string; expires: string }>(`/api/studio/portal/contacts/${contactId}/link`));
  return { ...r, token: r.link.split("/p/studio/link/")[1]! };
}
/** Opens a link in a new browser: the answer, and the browser (signed in if it worked). */
export async function enter(env: Env, token: string, from = ip()): Promise<{ b: Browser; res: Res }> {
  const b = browser(env);
  const res = await b.call("POST", `${PORTAL}/enter`, { token }, { "cf-connecting-ip": from });
  return { b, res };
}
export interface InPortal {
  b: Browser;
  contact: Rec<Contact>;
  clientId: string;
  /** The Set-Cookie header from signing in. */
  cookie: string;
}
/** A demo contact signed in to the portal from the link the team made, in their own browser. */
export async function portalAs(env: Env, team: Browser, clientName: string, contactName: string): Promise<InPortal> {
  const client = await findClient(team, clientName);
  const contact = await findContact(team, contactName, client.id);
  const { token } = await linkFor(team, contact.id);
  const { b, res } = await enter(env, token);
  if (res.status !== 200) throw new Error(`Couldn't open ${contactName}'s link: ${res.status} ${res.text}`);
  return { b, contact, clientId: client.id, cookie: res.headers.get("set-cookie") ?? "" };
}
/** A GET as this browser, with extra headers (a preview, a hand-made cookie). */
export const getWith = (b: Browser, path: string, headers: Record<string, string>) => b.call("GET", path, undefined, headers);
/** One call straight to the Worker at any address (https, to see the cookie's Secure flag). */
export async function raw(env: Env, url: string, init: RequestInit = {}): Promise<Response> {
  const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
  return worker.fetch!(new Request(url, init) as never, env, ctx);
}
/** The ids a contact's portal opens, by kind (features add theirs). */
export interface PortalIds {
  projects: string[];
  files: string[];
  [kind: string]: string[];
}
/**
 * A feature's part of the portal security crawl, in its own file
 * test/studio/crawl/<feature>.ts exporting `crawl`, so features built side
 * by side never edit this file. Use helpers only inside the functions
 * (this file loads the parts while it loads).
 */
export interface CrawlPart {
  feature: string;
  /** The feature's portal GET paths a contact can open. */
  gets?: (ids: PortalIds) => string[];
  /** Paths that open one record by id: with another client's ids, each must be 404. */
  foreign?: (ids: PortalIds) => string[];
  /** More ids of a client, as the team sees them, by kind. */
  ids?: (team: Browser, clientId: string) => Promise<Record<string, string[]>>;
  /** Internal data on the feature's records, each marked INTERNAL-ONLY. */
  addInternal?: (team: Browser, clientId: string, tag: string) => Promise<void>;
}
const PARTS: CrawlPart[] = Object.values(import.meta.glob<{ crawl: CrawlPart }>("./crawl/*.ts", { eager: true })).map((m) => m.crawl);
/** Every portal GET route a contact can open, one line per feature. */
export const PORTAL_GETS: { feature: string; paths: (ids: PortalIds) => string[] }[] = [
  { feature: "portal", paths: (ids) => ["/me", "/home", "/projects", ...ids.projects.map((id) => `/projects/${id}`)] },
  { feature: "threads", paths: (ids) => ["/threads", ...(ids.threads ?? []).map((id) => `/threads/${id}`)] },
  ...PARTS.filter((p) => p.gets).map((p) => ({ feature: p.feature, paths: p.gets! })),
];
/** Routes that open one record by id: given another client's ids, each must be 404. */
export const PORTAL_FOREIGN: { feature: string; paths: (ids: PortalIds) => string[] }[] = [
  { feature: "portal", paths: (ids) => [...ids.projects.map((id) => `/projects/${id}`), ...ids.files.map((id) => `/files/${id}`)] },
  { feature: "threads", paths: (ids) => [...[...(ids.threads ?? []), ...(ids.team_threads ?? [])].map((id) => `/threads/${id}`), ...(ids.post_files ?? []).map((id) => `/files/${id}`)] },
  ...PARTS.filter((p) => p.foreign).map((p) => ({ feature: p.feature, paths: p.foreign! })),
];
/** A client's ids as the team sees them (every project, shared or not). */
export async function idsOf(team: Browser, clientId: string): Promise<PortalIds> {
  const projects = await all<Project>(team, "project", clientId);
  const files = must(await team.get<{ items: { id: string }[] }>(`/api/files?entity=client&entity_id=${clientId}`)).items.map((f) => f.id);
  // Client messages (task 10): the client's topics, the team-only ones, and every file on a post in them.
  const threads = must(await team.get<{ threads: { id: string; team_only: boolean }[] }>(`/api/studio/threads?client=${clientId}`)).threads;
  const posts = await Promise.all(threads.map(async (t) => must(await team.get<{ posts: { files: { id: string }[] }[] }>(`/api/studio/threads/${t.id}`)).posts));
  const ids: PortalIds = {
    projects: projects.map((p) => p.id),
    files,
    threads: threads.filter((t) => !t.team_only).map((t) => t.id),
    team_threads: threads.filter((t) => t.team_only).map((t) => t.id),
    post_files: posts.flat().flatMap((p) => p.files.map((f) => f.id)),
  };
  for (const part of PARTS) if (part.ids) Object.assign(ids, await part.ids(team, clientId));
  return ids;
}
/**
 * Internal data on every kind of record a client has today, each marked
 * INTERNAL-ONLY: the client's notes, each project's internal note and fee
 * (a fee that's easy to spot), an internal item and an internal note on a
 * shared item, a hidden stage with an item marked to show, and a stored
 * file; and in client messages, a team-only note with a file in a client
 * topic and a team-only topic. Returns the fees, to look for in answers.
 */
export async function addInternal(team: Browser, clientId: string, tag: string): Promise<{ fees: number[] }> {
  must(await team.patch(`/api/r/client/${clientId}`, { notes: `${MARK} notes about ${tag}` }));
  const fees: number[] = [];
  for (const [i, p] of (await all<Project>(team, "project", clientId)).entries()) {
    const fee = 987_654_300 + i * 11 + tag.length;
    fees.push(fee);
    must(await team.patch(`/api/r/project/${p.id}`, { internal_note: `${MARK} project note ${tag}`, fee }));
    const stages = await all<Stage>(team, "stage", p.id);
    const items = await all<Item>(team, "item", p.id);
    const shared = items.find((x) => x.data.show_client);
    if (shared) must(await team.patch(`/api/r/item/${shared.id}`, { internal_note: `${MARK} item note ${tag}` }));
    // The team's updates on a shown item (task 6): an item thread, a post and its file, all team-only.
    const discussed = shared ?? items[0];
    if (discussed) {
      const update = new FormData();
      update.append("body", `${MARK} item update ${tag}`);
      update.append("file", new File([`${MARK} update file ${tag}`], `${MARK}-update-${tag}.txt`, { type: "text/plain" }));
      must(await team.call("POST", `/api/studio/updates/items/${discussed.id}`, update), 201);
    }
    must(await team.post("/api/r/item", { project_id: p.id, stage_id: stages[0]!.id, title: `${MARK} internal step ${tag}`, status: "working", show_client: false, description: `${MARK} description ${tag}` }), 201);
    const hidden = must(await team.post<Rec<Stage>>("/api/r/stage", { project_id: p.id, name: `${MARK} hidden stage ${tag}`, colour: "grey", order: 99, client_visible: false }), 201);
    must(await team.post("/api/r/item", { project_id: p.id, stage_id: hidden.id, title: `${MARK} shown step in a hidden stage ${tag}`, status: "working", show_client: true }), 201);
  }
  const form = new FormData();
  form.append("file", new File([`${MARK} file ${tag}`], `${MARK}-${tag}.txt`, { type: "text/plain" }));
  form.append("entity", "client");
  form.append("entity_id", clientId);
  must(await team.call("POST", "/api/files", form), 201);
  // Client messages (task 10): a team-only note with a file in a client topic, and a team-only topic.
  const topic = must(await team.post<{ thread: { id: string } }>("/api/studio/threads", { client_id: clientId, subject: `Opening hours ${tag}`, body: `A message the client sees, for ${tag}.` }), 201).thread.id;
  const note = new FormData();
  note.append("body", `${MARK} team note ${tag}`);
  note.append("internal", "true");
  note.append("files", new File([`${MARK} note file ${tag}`], `${MARK}-note-${tag}.txt`, { type: "text/plain" }));
  must(await team.call("POST", `/api/studio/threads/${topic}/posts`, note), 201);
  must(await team.post("/api/studio/threads", { client_id: clientId, subject: `${MARK} team-only topic ${tag}`, body: `${MARK} team-only message ${tag}`, team_only: true }), 201);
  for (const part of PARTS) await part.addInternal?.(team, clientId, tag);
  return { fees };
}
/** Everything a contact must never see in a portal answer from their own client's internal data, or another client's. */
export function leaks(text: string, o: { fees: number[]; foreign: string[] }): string[] {
  const found: string[] = [];
  if (text.includes(MARK)) found.push(MARK);
  for (const f of o.fees) for (const s of [String(f), String(f / 100), (f / 100).toLocaleString("en-IN")]) if (text.includes(s)) found.push(`fee ${s}`);
  if (/"fee"|internal_note|portal_key|"notes"/.test(text)) found.push("an internal field name");
  for (const s of o.foreign) if (s && text.includes(s)) found.push(s);
  return found;
}
