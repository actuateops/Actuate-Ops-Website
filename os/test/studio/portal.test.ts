// The client portal's foundation (docs/studio/plan.md, section 9): links
// from the team, signing in on a device, the contact's own pages (me,
// home, projects), asking for a new link, signing out, the team's send and
// cancel actions, renewal and View as client. The refusals and isolation
// are in portal-security.test.ts.
import { describe, expect, it } from "vitest";
import { browser } from "../harness.ts";
import { expiringToken } from "../../worker/guards.ts";
import { todayOf } from "../../worker/context.ts";
import { addDays } from "../../shared/dates.ts";
import type { Rec } from "../../shared/schema.ts";
import type { Contact, Notification } from "../../worker/products/studio/core.ts";
import { all, findClient, findContact, findProject, must, studioEnv, team } from "./helpers.ts";
import { enter, getWith, ip, linkFor, PORTAL, portalAs } from "./portal-helpers.ts";
interface Me {
  contact: { id: string; name: string; first_name: string; can_approve: boolean };
  client: { id: string; name: string; welcome: string };
  brand: { name: string; colour: string };
  people: { name: string }[];
  manager: string | null;
  team: string[];
  preview: null | { by: string; refused: string | null };
}
interface Card {
  id: string;
  name: string;
  progress: number;
  stage: { name: string } | null;
  next: { title: string } | null;
  status_label: string;
}
interface Home {
  needs_you: { id: string; title: string; due: string | null; action: { label: string; to: string } }[];
  projects: Card[];
  updates: { title: string; at: string }[];
}
interface Detail {
  project: Card & { summary: string; lead: string | null; stages: { id: string; name: string; items: { id: string; title: string; status_label: string; owner: string | null }[] }[] };
}
describe("Studio OS client portal", async () => {
  const { env } = studioEnv();
  const t = await team(env);
  const saffron = await findClient(t.owner, "Saffron Table");
  const aditi = await findContact(t.owner, "Aditi Kulkarni", saffron.id);
  it("makes a 14-day link for a contact who can use the portal, for roles that can edit clients", async () => {
    const r = await linkFor(t.manager, aditi.id);
    expect(r.link).toMatch(/^http:\/\/localhost(:\d+)?\/p\/studio\/link\/con_demo_saffron_1_x[0-9a-z]+\.[0-9a-f]{24}$/);
    expect(r.expires).toBe(addDays(todayOf(env), 14));
    expect((await t.member.post(`/api/studio/portal/contacts/${aditi.id}/link`)).status).toBe(403);
    // Meera can't use the portal: no link, and the reason says what to change.
    const meera = await findContact(t.owner, "Meera Joshi", saffron.id);
    const no = await t.owner.post(`/api/studio/portal/contacts/${meera.id}/link`);
    expect(no.status).toBe(409);
    expect(no.text).toContain("Can use the portal");
    const state = must(await t.member.get<{ can_open: boolean; why: string | null }>(`/api/studio/portal/contacts/${meera.id}`));
    expect(state.can_open).toBe(false);
  });
  it("signs the device in from the link: the cookie, last seen and the activity trail", async () => {
    const { b, res } = await enter(env, (await linkFor(t.owner, aditi.id)).token);
    expect(res.status, res.text).toBe(200);
    expect(res.headers.get("set-cookie")).toMatch(/^os_portal=con_demo_saffron_1_x/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const me = must(await b.get<Me>(`${PORTAL}/me`));
    expect(me.contact).toMatchObject({ id: aditi.id, name: "Aditi Kulkarni", first_name: "Aditi", can_approve: true });
    expect(me.client.name).toBe("Saffron Table");
    expect(me.client.welcome).toContain("Welcome, Saffron Table team");
    expect(me.brand.name).toBe("Actuate Ops");
    expect(me.manager).toBe("Riya Sharma");
    expect(me.team).toContain("Riya Sharma");
    // People who can use the portal: Aditi and Rohan, not Meera.
    expect(me.people.map((p) => p.name).sort()).toEqual(["Aditi Kulkarni", "Rohan Deshpande"]);
    expect(me.preview).toBeNull();
    const after = must(await t.owner.get<Rec<Contact>>(`/api/r/contact/${aditi.id}`));
    expect(after.data.last_seen).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const trail = must(await t.owner.get<{ items: { action: string; summary: string }[] }>(`/api/admin/audit?entity=contact&id=${aditi.id}`));
    expect(trail.items.some((a) => a.action === "portal" && a.summary.includes("opened the portal"))).toBe(true);
  });
  it("shows home: what needs them, their projects and recent updates", async () => {
    const { b } = await portalAs(env, t.owner, "Saffron Table", "Aditi Kulkarni");
    const home = must(await b.get<Home>(`${PORTAL}/home`));
    // The website's menus are waiting on the client and shown to them.
    const menus = home.needs_you.find((n) => n.title === "Menus and opening hours for each outlet");
    expect(menus?.action.label).toBe("See what we need");
    expect(menus?.action.to).toMatch(/^\/p\/studio\/projects\/pro_demo_saffron_web#/);
    const owned = (await all(t.owner, "project", saffron.id)).filter((p) => p.status !== "cancelled");
    expect(home.projects.map((p) => p.name).sort()).toEqual(owned.map((p) => p.title).sort());
    const web = home.projects.find((p) => p.name === "Website rebuild")!;
    expect(web.progress).toBeGreaterThan(0);
    expect(web.stage?.name).toBe("Content check");
    expect(web.next?.title).toBeTruthy();
    expect(home.updates.some((u) => u.title === "Done: Photo shoot shortlist")).toBe(true);
    // Other clients' work never shows.
    expect(JSON.stringify(home)).not.toMatch(/Indigo|Brightpath|Greenleaf/);
  });
  it("lists their projects and opens one: visible stages and only the steps shown to them", async () => {
    const { b } = await portalAs(env, t.owner, "Saffron Table", "Rohan Deshpande");
    const list = must(await b.get<{ projects: Card[] }>(`${PORTAL}/projects`));
    const owned = (await all(t.owner, "project", saffron.id)).filter((p) => p.status !== "cancelled");
    expect(list.projects.map((p) => p.id).sort()).toEqual(owned.map((p) => p.id).sort());
    const web = await findProject(t.owner, "Website rebuild", saffron.id);
    const d = must(await b.get<Detail>(`${PORTAL}/projects/${web.id}`)).project;
    expect(d.summary).toContain("four outlets");
    expect(d.lead).toBe("Riya Sharma");
    expect(d.stages.map((s) => s.name)).toEqual(["Kick-off", "Content check", "Design", "Build and test", "Launch"]);
    const titles = d.stages.flatMap((s) => s.items.map((i) => i.title));
    expect(titles).toContain("Home page design");
    expect(titles).not.toContain("Table booking flow");
    const menus = d.stages[1]!.items.find((i) => i.title.startsWith("Menus"))!;
    expect(menus.status_label).toBe("Waiting on you");
    expect(menus.owner).toBe("Kabir Rao");
  });
  it("emails a new link only to someone who may use the portal, with the same answer for anyone", async () => {
    const a = browser(env);
    const known = must(await a.call<{ message: string; link?: string }>("POST", `${PORTAL}/link`, { email: "Aditi@SaffronTable.example" }, { "cf-connecting-ip": ip() }));
    const unknown = must(await a.call<{ message: string; link?: string }>("POST", `${PORTAL}/link`, { email: "nobody@saffrontable.example" }, { "cf-connecting-ip": ip() }));
    const noPortal = must(await a.call<{ message: string; link?: string }>("POST", `${PORTAL}/link`, { email: "meera@saffrontable.example" }, { "cf-connecting-ip": ip() }));
    expect(known.message.replace(/\S+@\S+/, "")).toBe(unknown.message.replace(/\S+@\S+/, ""));
    // A demo hands the link back; it works.
    expect(known.link).toMatch(/\/p\/studio\/link\//);
    expect(unknown.link).toBeUndefined();
    expect(noPortal.link).toBeUndefined();
    expect((await enter(env, known.link!.split("/p/studio/link/")[1]!)).res.status).toBe(200);
    const log = await all<Notification>(t.owner, "notification", saffron.id);
    expect(log.some((x) => x.data.contact_id === aditi.id && x.data.kind === "portal_link" && x.data.link === known.link)).toBe(true);
    expect((await a.call("POST", `${PORTAL}/link`, { email: "not an email" }, { "cf-connecting-ip": ip() })).status).toBe(400);
  });
  it("doesn't hand links back on a real install", async () => {
    const { env: live } = studioEnv();
    const owner = browser(live);
    await owner.as("owner");
    live.DEMO = "0";
    const r = must(await owner.call<{ link?: string; message: string }>("POST", `${PORTAL}/link`, { email: "aditi@saffrontable.example" }, { "cf-connecting-ip": ip() }));
    expect(r.link).toBeUndefined();
    expect(r.message).toContain("If aditi@saffrontable.example can use our client portal");
  });
  it("signs out: the cookie goes and the portal answers signed_out", async () => {
    const { b } = await portalAs(env, t.owner, "Saffron Table", "Aditi Kulkarni");
    const out = await b.post(`${PORTAL}/leave`);
    expect(out.status).toBe(200);
    expect(out.headers.get("set-cookie")).toMatch(/^os_portal=;.*Max-Age=0/);
    const me = await b.get<{ code: string }>(`${PORTAL}/me`);
    expect(me.status).toBe(401);
    expect(me.json.code).toBe("signed_out");
  });
  it("sends the link as a portal_link notification, and says when it can't", async () => {
    const r = must(await t.owner.post<{ status: string; message: string }>(`/api/studio/portal/contacts/${aditi.id}/send`));
    expect(r.status).toBe("queued");
    expect(r.message).toContain("queued to go to Aditi by email");
    const n = (await all<Notification>(t.owner, "notification", saffron.id)).find((x) => x.data.contact_id === aditi.id && x.data.kind === "portal_link" && x.data.subject.startsWith("Your link"))!;
    expect(n.data.link).toMatch(/\/p\/studio\/link\//);
    expect(n.data.status).toBe("queued");
    expect((await t.member.post(`/api/studio/portal/contacts/${aditi.id}/send`)).status).toBe(403);
  });
  it("renews a sign-in with fewer than 15 days left, and leaves a newer one alone", async () => {
    // Older sign-ins, made by hand with the contact's key from the database.
    const { b } = await portalAs(env, t.owner, "Saffron Table", "Aditi Kulkarni");
    const contact = await env.DB.prepare("SELECT json_extract(data, '$.portal_key') AS k FROM records WHERE id = ?").bind(aditi.id).first<{ k: string }>();
    const old = await expiringToken(env, "studio-session", aditi.id, 30, contact!.k, addDays(todayOf(env), -20));
    const renewed = await getWith(b, `${PORTAL}/me`, { cookie: `os_portal=${old.token}` });
    expect(renewed.status).toBe(200);
    expect(renewed.headers.get("set-cookie")).toMatch(/^os_portal=con_demo_saffron_1_x.*Max-Age=2592000/);
    const recent = await expiringToken(env, "studio-session", aditi.id, 30, contact!.k, addDays(todayOf(env), -10));
    const kept = await getWith(b, `${PORTAL}/me`, { cookie: `os_portal=${recent.token}` });
    expect(kept.status).toBe(200);
    expect(kept.headers.get("set-cookie")).toBeNull();
  });
  it("lets the team view as a client, read-only, and says who looked", async () => {
    const view = must(await getWith(t.member, `${PORTAL}/me`, { "x-studio-preview": aditi.id }));
    expect((view as unknown as Me).contact.name).toBe("Aditi Kulkarni");
    expect((view as unknown as Me).preview).toEqual({ by: "Kabir Rao", refused: null });
    const home = await getWith(t.owner, `${PORTAL}/home`, { "x-studio-preview": aditi.id });
    expect(home.status).toBe(200);
    const write = await t.owner.call<{ code: string }>("POST", `${PORTAL}/leave`, {}, { "x-studio-preview": aditi.id });
    expect(write.status).toBe(403);
    expect(write.json.code).toBe("preview");
    const trail = must(await t.owner.get<{ items: { summary: string }[] }>(`/api/admin/audit?entity=contact&id=${aditi.id}`));
    expect(trail.items.some((a) => a.summary === "Kabir Rao viewed the portal as Aditi Kulkarni")).toBe(true);
  });
  it("cancels access: the person's cookie and every link they had stop at once", async () => {
    const link = await linkFor(t.owner, aditi.id);
    const { b } = await portalAs(env, t.owner, "Saffron Table", "Aditi Kulkarni");
    expect((await b.get(`${PORTAL}/me`)).status).toBe(200);
    expect((await t.member.post(`/api/studio/portal/contacts/${aditi.id}/cancel`)).status).toBe(403);
    const r = must(await t.manager.post<{ message: string }>(`/api/studio/portal/contacts/${aditi.id}/cancel`));
    expect(r.message).toContain("links and sign-ins have stopped working");
    const me = await b.get<{ code: string }>(`${PORTAL}/me`);
    expect(me.status).toBe(401);
    expect(me.json.code).toBe("signed_out");
    expect(me.headers.get("set-cookie")).toMatch(/^os_portal=;/);
    const again = await enter(env, link.token);
    expect(again.res.status).toBe(401);
    expect((again.res.json as { reason: string }).reason).toBe("stopped");
    // A new link works.
    expect((await enter(env, (await linkFor(t.owner, aditi.id)).token)).res.status).toBe(200);
  });
});
