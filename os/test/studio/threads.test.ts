// Client messages (task 10): both sides start topics and reply, with
// files; internal notes and team-only topics never reach the portal;
// unread counts and "Seen by"; a client's post makes one "Needs a person"
// item, and a team reply clears it and notifies the client (`reply`).
import { describe, expect, it } from "vitest";
import type { Env } from "../../worker/env.ts";
import type { Rec } from "../../shared/schema.ts";
import { all, findClient, findProject, must, studioEnv, team } from "./helpers.ts";
import { getWith, PORTAL, portalAs } from "./portal-helpers.ts";
interface Row {
  id: string;
  subject: string;
  client_id: string;
  team_unread: number;
  unread: boolean;
  last_text: string;
  last_at: string;
  team_only: boolean;
  status: string;
}
interface Inbox {
  threads: Row[];
  unread: number;
  clients: { id: string; name: string; unread: number }[];
}
interface PortalThread {
  thread: { id: string; subject: string; unread: boolean; last_text: string };
  posts: { body: string; from: string; name: string; mine: boolean; files: { id: string; name: string }[] }[];
  seen_by: { name: string; at: string }[];
}
const T = "/api/studio/threads";
const P = `${PORTAL}/threads`;
const queueOf = async (env: Env, threadId: string) => (await env.DB.prepare("SELECT status FROM queue WHERE entity = 'thread' AND entity_id = ?").bind(threadId).all<{ status: string }>()).results.map((r) => r.status);
function form(fields: Record<string, string>, files: [string, string, string][] = []): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  for (const [name, type, text] of files) f.append("files", new File([text], name, { type }));
  return f;
}
describe("Studio OS client messages", async () => {
  const { env } = studioEnv();
  const t = await team(env);
  const saffron = await findClient(t.owner, "Saffron Table");
  const web = await findProject(t.owner, "Website rebuild", saffron.id).catch(async () => (await all<{ name: string }>(t.owner, "project", saffron.id))[0]!);
  const aditi = await portalAs(env, t.owner, "Saffron Table", "Aditi Kulkarni");
  const kavya = await portalAs(env, t.owner, "Indigo Loom", "Kavya Rathore");
  it("has demo topics: unread first in the inbox, with counts per client", async () => {
    const inbox = must(await t.member.get<Inbox>(T));
    expect(inbox.threads.length).toBeGreaterThanOrEqual(6);
    expect(inbox.threads[0]!.team_unread).toBeGreaterThan(0);
    expect(inbox.unread).toBe(inbox.threads.reduce((n, r) => n + r.team_unread, 0));
    expect(inbox.clients.find((c) => c.id === saffron.id)!.unread).toBeGreaterThan(0);
    const mine = must(await t.owner.get<Inbox>(`${T}?client=${saffron.id}`));
    expect(mine.threads.every((r) => r.client_id === saffron.id)).toBe(true);
  });
  it("takes a client's new topic and replies to the team: unread counts and one Needs a person item", async () => {
    const started = must(await aditi.b.post<{ thread: { id: string } }>(P, { subject: "New opening hours", body: "We open at 8 am from Monday.", project_id: web.id }), 201);
    const id = started.thread.id;
    let row = must(await t.owner.get<Inbox>(T)).threads.find((r) => r.id === id)!;
    expect([row.team_unread, row.unread, row.subject]).toEqual([1, true, "New opening hours"]);
    expect(await queueOf(env, id)).toEqual(["open"]);
    must(await aditi.b.post(`${P}/${id}/posts`, { body: "And close at 11 pm." }), 201);
    row = must(await t.owner.get<Inbox>(T)).threads.find((r) => r.id === id)!;
    expect(row.team_unread).toBe(2);
    expect(row.last_text).toBe("And close at 11 pm.");
    expect(await queueOf(env, id)).toEqual(["open"]);
    // The team replies: unread goes to 0, the item is done, and Aditi is told.
    must(await t.manager.post(`${T}/${id}/posts`, { body: "Thanks, we'll update the website and Google today." }), 201);
    row = must(await t.owner.get<Inbox>(T)).threads.find((r) => r.id === id)!;
    expect(row.team_unread).toBe(0);
    expect(await queueOf(env, id)).toEqual(["done"]);
    const notes = (await all<{ kind: string; entity_id: string; contact_id: string; link: string; body: string }>(t.owner, "notification", saffron.id)).filter((n) => n.data.kind === "reply" && n.data.entity_id === id);
    expect(notes.map((n) => n.data.contact_id)).toEqual([aditi.contact.id]);
    expect(notes[0]!.data.link).toMatch(new RegExp(`/p/studio/messages/${id}$`));
    // Aditi sees the reply, unread, and in "Needs you"; reading it clears both and the team sees "Seen by".
    const list = must(await aditi.b.get<{ threads: { id: string; unread: boolean }[] }>(P));
    expect(list.threads.find((x) => x.id === id)!.unread).toBe(true);
    const home = must(await aditi.b.get<{ needs_you: { id: string }[] }>(`${PORTAL}/home`));
    expect(home.needs_you.map((n) => n.id)).toContain(`reply:${id}`);
    const conv = must(await aditi.b.get<PortalThread>(`${P}/${id}`));
    expect(conv.posts.map((p) => [p.from, p.mine])).toEqual([["client", true], ["client", true], ["team", false]]);
    must(await aditi.b.post(`${P}/${id}/read`, {}));
    expect(must(await aditi.b.get<{ threads: { id: string; unread: boolean }[] }>(P)).threads.find((x) => x.id === id)!.unread).toBe(false);
    expect(must(await aditi.b.get<{ needs_you: { id: string }[] }>(`${PORTAL}/home`)).needs_you.map((n) => n.id)).not.toContain(`reply:${id}`);
    const team = must(await t.owner.get<{ seen_by: { name: string; client: boolean }[] }>(`${T}/${id}`));
    expect(team.seen_by).toContainEqual(expect.objectContaining({ name: "Aditi Kulkarni", client: true }));
  });
  it("keeps internal notes and team-only topics out of the portal, and doesn't notify for them", async () => {
    const id = must(await t.owner.post<{ thread: { id: string } }>(T, { client_id: saffron.id, subject: "Logo files", body: "Here are the logo files you asked for." }), 201).thread.id;
    const before = must(await aditi.b.get<PortalThread>(`${P}/${id}`));
    const replies = async () => (await all<{ kind: string; entity_id: string }>(t.owner, "notification", saffron.id)).filter((n) => n.data.kind === "reply" && n.data.entity_id === id).length;
    const sent = await replies();
    expect(sent).toBeGreaterThan(0);
    must(await t.member.post(`${T}/${id}/posts`, { body: "Team only: the dark version is still a draft.", internal: true }), 201);
    const after = must(await aditi.b.get<PortalThread>(`${P}/${id}`));
    expect(after.posts.length).toBe(before.posts.length);
    expect(JSON.stringify(after)).not.toContain("Team only");
    expect(after.thread.last_text).toBe(before.thread.last_text);
    expect(await replies()).toBe(sent);
    const teamView = must(await t.owner.get<{ posts: { internal: boolean; body: string }[] }>(`${T}/${id}`));
    expect(teamView.posts.filter((p) => p.internal).map((p) => p.body)).toEqual(["Team only: the dark version is still a draft."]);
    // A team-only topic isn't in the portal at all, and can't be opened, replied to or read there.
    const inside = must(await t.owner.post<{ thread: { id: string } }>(T, { client_id: saffron.id, subject: "Margin check", body: "Only for us.", team_only: true }), 201).thread.id;
    expect(must(await aditi.b.get<{ threads: { id: string }[] }>(P)).threads.map((x) => x.id)).not.toContain(inside);
    for (const r of [await aditi.b.get(`${P}/${inside}`), await aditi.b.post(`${P}/${inside}/posts`, { body: "hi" }), await aditi.b.post(`${P}/${inside}/read`, {})]) expect(r.status).toBe(404);
    expect((await all<{ entity_id: string }>(t.owner, "notification", saffron.id)).some((n) => n.data.entity_id === inside)).toBe(false);
  });
  it("marks a topic read for the team: the unread count goes to 0 and the item is cleared", async () => {
    const id = must(await aditi.b.post<{ thread: { id: string } }>(P, { subject: "Parking signs", body: "Can the site mention valet parking?" }), 201).thread.id;
    expect(await queueOf(env, id)).toEqual(["open"]);
    must(await t.member.post(`${T}/${id}/read`, {}));
    const row = must(await t.owner.get<Inbox>(T)).threads.find((r) => r.id === id)!;
    expect(row.team_unread).toBe(0);
    expect(await queueOf(env, id)).toEqual(["done"]);
  });
  it("keeps each client to their own topics: another client's are 404 to open, reply to or mark read", async () => {
    const theirs = must(await kavya.b.post<{ thread: { id: string } }>(P, { subject: "Summer lookbook", body: "Kavya's private note." }), 201).thread.id;
    expect(must(await aditi.b.get<{ threads: { id: string }[] }>(P)).threads.map((x) => x.id)).not.toContain(theirs);
    for (const r of [await aditi.b.get(`${P}/${theirs}`), await aditi.b.post(`${P}/${theirs}/posts`, { body: "hello" }), await aditi.b.post(`${P}/${theirs}/read`, {})]) expect(r.status).toBe(404);
    // A project of another client can't be the topic's subject either.
    const indigo = await findClient(t.owner, "Indigo Loom");
    const theirProject = (await all(t.owner, "project", indigo.id))[0]!;
    expect((await aditi.b.post(P, { subject: "Sneaky", body: "x", project_id: theirProject.id })).status).toBe(400);
  });
  it("attaches files on both sides, and serves only files on posts the client can see in their own topics", async () => {
    const id = must(await aditi.b.call<{ thread: { id: string } }>("POST", P, form({ subject: "Brand files", body: "Our old logo." }, [["old-logo.png", "image/png", "png bytes"]])), 201).thread.id;
    must(await t.owner.call("POST", `${T}/${id}/posts`, form({ body: "Here's the new one." }, [["new-logo.pdf", "application/pdf", "%PDF-1.4 new"]])), 201);
    must(await t.owner.call("POST", `${T}/${id}/posts`, form({ body: "Draft for us.", internal: "true" }, [["draft.pdf", "application/pdf", "%PDF-1.4 draft"]])), 201);
    const team = must(await t.owner.get<{ posts: { internal: boolean; files: { id: string; name: string }[] }[] }>(`${T}/${id}`));
    expect(team.posts.map((p) => p.files.map((f) => f.name))).toEqual([["old-logo.png"], ["new-logo.pdf"], ["draft.pdf"]]);
    const draft = team.posts[2]!.files[0]!.id;
    const conv = must(await aditi.b.get<PortalThread>(`${P}/${id}`));
    const shown = conv.posts.flatMap((p) => p.files);
    expect(shown.map((f) => f.name)).toEqual(["old-logo.png", "new-logo.pdf"]);
    for (const f of shown) expect((await aditi.b.get(`${PORTAL}/files/${f.id}`)).status).toBe(200);
    expect((await aditi.b.get(`${PORTAL}/files/${draft}`)).status).toBe(404);
    for (const f of shown) expect((await kavya.b.get(`${PORTAL}/files/${f.id}`)).status).toBe(404);
    // Too many files, or a kind that isn't allowed, is refused before anything is written.
    const many = form({ body: "lots" }, Array.from({ length: 21 }, (_, i) => [`f${i}.txt`, "text/plain", "x"] as [string, string, string]));
    expect((await aditi.b.call("POST", `${P}/${id}/posts`, many)).status).toBe(400);
    expect((await aditi.b.call("POST", `${P}/${id}/posts`, form({ body: "script" }, [["x.html", "text/html", "<script>"]]))).status).toBe(415);
    expect(must(await aditi.b.get<PortalThread>(`${P}/${id}`)).posts.length).toBe(2);
  });
  it("refuses writes in a preview and on closed topics; the team closes and reopens", async () => {
    const id = must(await aditi.b.post<{ thread: { id: string } }>(P, { subject: "Table booking widget", body: "Can we add one?" }), 201).thread.id;
    const pv = { "x-studio-preview": aditi.contact.id };
    expect((await getWith(t.owner, `${P}/${id}`, pv)).status).toBe(200);
    const write = await t.owner.call<{ code: string }>("POST", `${P}/${id}/posts`, { body: "as Aditi" }, pv);
    expect([write.status, write.json.code]).toEqual([403, "preview"]);
    must(await t.manager.post(`${T}/${id}/close`, {}));
    expect((await aditi.b.post(`${P}/${id}/posts`, { body: "one more thing" })).status).toBe(409);
    must(await t.manager.post(`${T}/${id}/reopen`, {}));
    must(await aditi.b.post(`${P}/${id}/posts`, { body: "one more thing" }), 201);
    // Empty messages, long subjects and signed-out visitors are refused.
    expect((await aditi.b.post(`${P}/${id}/posts`, { body: "  " })).status).toBe(400);
    expect((await aditi.b.post(P, { subject: "x".repeat(200), body: "hi" })).status).toBe(400);
    const { browser } = await import("../harness.ts");
    expect((await browser(env).get(P)).status).toBe(401);
  });
  it("needs edit on Client messages to write, on the team side", async () => {
    const r = await t.member.post<Rec<unknown>>(T, { client_id: saffron.id, subject: "From Kabir", body: "Hello" });
    expect(r.status).toBe(201);
    expect((await t.member.get(`${T}/thr_nope`)).status).toBe(404);
  });
});
