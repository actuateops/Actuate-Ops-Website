// Studio OS's item updates (task 6): the team's discussion on a board item
// in its one "item" thread, @mentions that make "Needs a person" items,
// files kept for the post, the item's activity in plain words, who may do
// what, and item threads never reaching the client portal.
import { beforeAll, describe, expect, it } from "vitest";
import { activityText } from "../../worker/products/studio/features/updates/words.ts";
import { DEMO_TEAM } from "../../worker/products/studio/seed.ts";
import { all, must, studioEnv, team, type Browser, type Role } from "./helpers.ts";
import { MARK, PORTAL, portalAs } from "./portal-helpers.ts";
const P = "pro_demo_saffron_web";
const ITEM = "ite_demo_saffron_web_2_1";
interface Person {
  id: string;
  name: string;
}
interface FileView {
  id: string;
  name: string;
  type: string;
  size: number;
  by: string;
  update_id: string;
}
interface Update {
  id: string;
  at: string;
  author: Person;
  body: string;
  mentions: Person[];
  files: FileView[];
}
interface Panel {
  item: { id: string; title: string };
  updates: Update[];
  files: FileView[];
  activity: { id: string; at: string; who: string; text: string }[];
  people: Person[];
}
const U = "/api/studio/updates/items";
const panel = async (b: Browser, id: string) => must(await b.get<Panel>(`${U}/${id}`));
const form = (body: string, mentions: string[] = [], files: File[] = []) => {
  const f = new FormData();
  f.append("body", body);
  f.append("mentions", JSON.stringify(mentions));
  for (const x of files) f.append("file", x);
  return f;
};
describe("Studio OS item updates", () => {
  const { env } = studioEnv();
  let t: Record<Role, Browser>;
  let item: string;
  beforeAll(async () => {
    t = await team(env);
    // A fresh item of its own, so the demo's updates don't mix in.
    const stages = must(await t.owner.get<{ stages: { id: string }[] }>(`/api/studio/projects/${P}/board`)).stages;
    item = must(await t.owner.post<{ item: { id: string } }>(`/api/studio/projects/${P}/items`, { stage_id: stages[0]!.id, title: "Homepage hero copy" }), 201).item.id;
  });
  it("shows the demo's updates newest first, with names and mention chips", async () => {
    const p = await panel(t.member, ITEM);
    expect(p.item.id).toBe(ITEM);
    expect(p.updates.map((u) => u.author.name)).toEqual(["Kabir Rao", "Riya Sharma"]);
    expect(p.updates[1]!.mentions).toEqual([{ id: DEMO_TEAM.member, name: "Kabir Rao" }]);
    expect(p.people.map((x) => x.name).sort()).toEqual(["Kabir Rao", "Neelesh Jain", "Riya Sharma"]);
  });
  it("posts an update in the item's one thread, made with the first update", async () => {
    expect((await panel(t.owner, item)).updates).toEqual([]);
    const r = must(await t.manager.call<Panel & { update: Update }>("POST", `${U}/${item}`, form("First draft is in the shared folder.")), 201);
    expect(r.update).toMatchObject({ body: "First draft is in the shared folder.", author: { id: DEMO_TEAM.manager, name: "Riya Sharma" }, mentions: [], files: [] });
    must(await t.member.post(`${U}/${item}`, { body: "I'll review it this afternoon." }), 201);
    const threads = (await all<{ kind: string; item_id: string; project_id: string; client_id: string; last_text: string }>(t.owner, "thread")).filter((x) => x.data.item_id === item);
    expect(threads).toHaveLength(1);
    expect(threads[0]!.data).toMatchObject({ kind: "item", project_id: P, client_id: "cli_demo_saffron", last_text: "I'll review it this afternoon." });
    const posts = await all<{ internal: boolean; author_kind: string }>(t.owner, "post", threads[0]!.id);
    expect(posts).toHaveLength(2);
    for (const x of posts) expect(x.data).toMatchObject({ internal: true, author_kind: "team" });
    const p = await panel(t.owner, item);
    expect(p.updates.map((u) => u.body)).toEqual(["I'll review it this afternoon.", "First draft is in the shared folder."]);
  });
  it("gives each person mentioned a Needs a person item saying who mentioned them", async () => {
    const r = must(await t.owner.call<{ update: Update }>("POST", `${U}/${item}`, form("@Kabir Rao and @Riya Sharma can you check the headline?", [DEMO_TEAM.member, DEMO_TEAM.manager, DEMO_TEAM.member])), 201);
    expect(r.update.mentions.map((m) => m.name)).toEqual(["Kabir Rao", "Riya Sharma"]);
    const q = await env.DB.prepare("SELECT title, detail, entity, entity_id, payload FROM queue WHERE kind = 'mention' AND entity_id = ? ORDER BY title").bind(item).all<{ title: string; detail: string; entity: string; payload: string }>();
    expect(q.results.map((x) => x.title)).toEqual(['Neelesh Jain mentioned Kabir Rao on "Homepage hero copy"', 'Neelesh Jain mentioned Riya Sharma on "Homepage hero copy"']);
    expect(q.results[0]!.detail).toContain("can you check the headline?");
    expect(JSON.parse(q.results[0]!.payload)).toMatchObject({ user: DEMO_TEAM.member, by: DEMO_TEAM.owner });
    // Mentioning yourself makes no item; people outside the team are refused.
    must(await t.member.post(`${U}/${item}`, { body: "Noted, @Kabir Rao.", mentions: [DEMO_TEAM.member] }), 201);
    const mine = await env.DB.prepare("SELECT COUNT(*) AS n FROM queue WHERE kind = 'mention' AND entity_id = ? AND title LIKE 'Kabir Rao mentioned%'").bind(item).first<{ n: number }>();
    expect(mine!.n).toBe(0);
    const out = await t.owner.post(`${U}/${item}`, { body: "Hello", mentions: ["u_not_on_the_team"] });
    expect(out.status).toBe(400);
    expect(out.text).toContain("people on your team");
  });
  it("keeps attached files for the post, lists them on the Files tab and serves them to the team", async () => {
    const pdf = new File(["%PDF-1.4 brief"], "hero-brief.pdf", { type: "application/pdf" });
    const png = new File([new Uint8Array([137, 80, 78, 71])], "hero.png", { type: "image/png" });
    const r = must(await t.member.call<{ update: Update }>("POST", `${U}/${item}`, form("The brief and a first picture.", [], [pdf, png])), 201);
    expect(r.update.files.map((f) => f.name)).toEqual(["hero-brief.pdf", "hero.png"]);
    const rows = await env.DB.prepare("SELECT entity, entity_id FROM files WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(r.update.files.map((f) => f.id))).all<{ entity: string; entity_id: string }>();
    for (const row of rows.results) expect(row).toEqual({ entity: "post", entity_id: r.update.id });
    const p = await panel(t.owner, item);
    expect(p.files.map((f) => f.name)).toEqual(["hero-brief.pdf", "hero.png"].reverse());
    expect(p.files[0]).toMatchObject({ by: "Kabir Rao", update_id: r.update.id });
    const got = await t.manager.get(`/api/files/${r.update.files[0]!.id}`);
    expect(got.status).toBe(200);
    // Only an update with files or words; a file of a refused type keeps nothing.
    expect((await t.owner.call("POST", `${U}/${item}`, form("  "))).status).toBe(400);
    const before = (await panel(t.owner, item)).updates.length;
    const bad = await t.owner.call("POST", `${U}/${item}`, form("A program", [], [new File(["x"], "run.exe", { type: "application/x-msdownload" })]));
    expect(bad.status).toBe(415);
    expect((await panel(t.owner, item)).updates.length).toBe(before);
    const stray = await env.DB.prepare("SELECT COUNT(*) AS n FROM files WHERE name = 'run.exe'").first<{ n: number }>();
    expect(stray!.n).toBe(0);
  });
  it("shows the item's activity in plain words, newest first", async () => {
    must(await t.owner.patch(`/api/studio/projects/${P}/items/${item}`, { status: "working", owner: DEMO_TEAM.member }));
    const p = await panel(t.member, item);
    const words = p.activity.map((a) => `${a.who} ${a.text}`);
    expect(words[0]).toBe("Neelesh Jain changed the status and the owner");
    expect(words).toContain("Kabir Rao posted an update, with 2 files");
    expect(words).toContain("Neelesh Jain posted an update, mentioning Kabir Rao and Riya Sharma");
    expect(words.at(-1)).toBe("Neelesh Jain added this item");
    expect(activityText("update", "X: Show to client, Due")).toBe("changed whether the client sees it and the due date");
  });
  it("lets every team role read and post, and refuses anyone signed out or a missing item", async () => {
    for (const b of [t.owner, t.manager, t.member]) expect((await b.get(`${U}/${item}`)).status).toBe(200);
    const { browser } = await import("../harness.ts");
    const out = browser(env);
    expect((await out.get(`${U}/${item}`)).status).toBe(401);
    expect((await out.post(`${U}/${item}`, { body: "Hi" })).status).toBe(401);
    expect((await t.owner.get(`${U}/ite_missing`)).status).toBe(404);
    expect((await t.owner.post(`${U}/ite_missing`, { body: "Hi" })).status).toBe(404);
  });
  it("never shows an item's updates or their files in the client portal", async () => {
    const f = new File([`${MARK} update file`], `${MARK}-update.txt`, { type: "text/plain" });
    const r = must(await t.owner.call<{ update: Update }>("POST", `${U}/${ITEM}`, form(`${MARK} what we think of the client's menus`, [], [f])), 201);
    const p = await portalAs(env, t.owner, "Saffron Table", "Aditi Kulkarni");
    const projects = must(await p.b.get<{ projects: { id: string }[] }>(`${PORTAL}/projects`)).projects;
    for (const path of ["/me", "/home", "/projects", ...projects.map((x) => `/projects/${x.id}`)]) {
      const res = await p.b.get(`${PORTAL}${path}`);
      expect(res.status, path).toBe(200);
      expect(res.text, path).not.toContain(MARK);
      expect(res.text, path).not.toContain(r.update.id);
    }
    expect((await p.b.get(`${PORTAL}/files/${r.update.files[0]!.id}`)).status).toBe(404);
  });
});
