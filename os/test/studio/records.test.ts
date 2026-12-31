// Studio OS's records (task 3): the definitions and their colours, the demo
// seed, what each role may do with generic records (/api/r/...), the
// fields only Studio OS sets, the board's rules (progress, done_at,
// deletes) and notify().
import { beforeAll, describe, expect, it } from "vitest";
import type { Boot, Business } from "../../shared/api.ts";
import type { Rec } from "../../shared/schema.ts";
import { addDays } from "../../shared/dates.ts";
import { entitiesIn, entityOf, protectedOf } from "../../shared/entities.ts";
import { STATUS_COLOURS, STUDIO_ENTITIES, statusColour } from "../../shared/products/studio/entities/index.ts";
import { STATUS_COLOURS as COLOUR_NAMES } from "../../shared/products/studio/vocab.ts";
import { progressOf, type Client, type Contact, type Item, type Project, type Stage } from "../../worker/products/studio/core.ts";
import { notify } from "../../worker/products/studio/notify.ts";
import { browser } from "../harness.ts";
import { all, findClient, findContact, findItem, findProject, findStage, must, studioEnv, team, type Browser, type Role } from "./helpers.ts";
const KINDS = ["client", "contact", "project", "stage", "item", "deliverable", "request", "access", "thread", "post", "asset", "report", "ticket", "meeting", "playbook", "notification", "timelog", "proposal"];
describe("Studio OS record definitions", () => {
  it("has every kind of record in the data model, as Studio OS's own", () => {
    expect([...entitiesIn("studio")].sort()).toEqual(["invoice", "payment", ...KINDS].sort());
    expect(STUDIO_ENTITIES.map((e) => e.name).sort()).toEqual([...KINDS].sort());
    // Not CA OS's client or Event OS's proposal.
    expect(entityOf("studio", "client")!.fields.some((f) => f.key === "portal_welcome")).toBe(true);
    expect(entityOf("studio", "proposal")!.number).toEqual({ key: "number", prefix: "PR" });
    expect(entityOf("studio", "ticket")!.number).toEqual({ key: "number", prefix: "SR" });
    expect(protectedOf("studio", "contact")).toEqual(["portal_key", "last_seen"]);
    expect(protectedOf("ca", "client")).toEqual(["portal_key"]);
  });
  it("gives every status a colour name and a platform tone", () => {
    const tones = ["neutral", "brand", "good", "warn", "bad", "info"];
    for (const e of STUDIO_ENTITIES) {
      for (const s of e.statuses ?? []) {
        expect(COLOUR_NAMES, `${e.name}.${s.value}`).toContain(STATUS_COLOURS[e.name]![s.value]);
        expect(tones, `${e.name}.${s.value}`).toContain(s.tone);
      }
      if (e.statuses) expect(e.fields.find((f) => f.key === "status")?.options, e.name).toBe(e.statuses);
    }
    expect(STATUS_COLOURS.item).toEqual({ not_started: "grey", working: "orange", stuck: "red", waiting_client: "purple", review: "blue", done: "green" });
    expect(STATUS_COLOURS.deliverable).toEqual({ draft: "grey", waiting: "purple", changes: "red", approved: "green" });
    expect(statusColour("client", "left")).toBe("dark");
    expect(statusColour("item", "nonsense")).toBe("grey");
  });
  it("puts every money field behind Billing and never in the shared amount column", () => {
    for (const e of STUDIO_ENTITIES) {
      for (const f of e.fields.filter((x) => x.type === "money")) expect(f.module, `${e.name}.${f.key}`).toBe("billing");
      expect(e.promote?.amount, e.name).toBeUndefined();
      expect(e.amount, e.name).toBeUndefined();
    }
    expect(entityOf("studio", "project")!.fields.find((f) => f.key === "fee")!.type).toBe("money");
  });
  it("works out progress as the share of items done", () => {
    expect(progressOf([])).toBe(0);
    expect(progressOf([{ status: "done" }, { status: "working" }, { status: "stuck" }])).toBe(33);
    expect(progressOf([{ status: "done" }, { status: "done" }])).toBe(100);
  });
});
describe("Studio OS demo data", () => {
  const { env } = studioEnv();
  let boot: Boot;
  let t: Record<Role, Browser>;
  beforeAll(async () => {
    const stranger = browser(env);
    boot = must(await stranger.get<Boot>("/api/boot"));
    t = await team(env);
  });
  it("has the team: an owner, an account manager and a team member", () => {
    expect(boot.demoReady).toBe(true);
    expect(boot.demoUsers).toEqual([
      { role: "owner", name: "Neelesh Jain" },
      { role: "manager", name: "Riya Sharma" },
      { role: "member", name: "Kabir Rao" },
    ]);
  });
  it("has made-up business details for bills, with no real UPI ID", async () => {
    const s = must(await t.owner.get<{ business: Business }>("/api/admin/settings"));
    expect(s.business.legal_name).toMatch(/demo/i);
    expect(s.business.upi).toBe("actuate.demo@examplebank");
    expect(s.business.email).toMatch(/\.example$/);
    expect(s.business.gstin).toMatch(/^29[A-Z0-9]{13}$/);
  });
  it("has the four made-up clients with their contacts", async () => {
    const clients = await all<{ status: string; city: string; email: string }>(t.owner, "client");
    expect(clients.map((c) => [c.title, c.status, c.data.city])).toEqual([
      ["Brightpath Learning", "active", "Bengaluru"],
      ["Greenleaf Organics", "paused", "Hyderabad"],
      ["Indigo Loom", "onboarding", "Jaipur"],
      ["Saffron Table", "active", "Pune"],
    ]);
    const contacts = await all<Contact>(t.owner, "contact");
    for (const c of clients) {
      const mine = contacts.filter((x) => x.parent_id === c.id);
      expect(mine.length, c.title).toBeGreaterThanOrEqual(2);
      expect(mine.length, c.title).toBeLessThanOrEqual(3);
      expect(mine.some((x) => x.data.can_approve && x.data.portal), c.title).toBe(true);
      expect(c.data.email).toMatch(/\.example$/);
    }
    expect(contacts.some((x) => !x.data.portal)).toBe(true);
    expect(contacts.some((x) => x.data.notify === "none")).toBe(true);
    for (const x of contacts) {
      expect(x.data.portal_key, x.title).toMatch(/^[0-9a-f]{24}$/);
      if (x.data.email) expect(x.data.email).toMatch(/@[a-z]+\.example$/);
      expect(x.data.phone).toMatch(/^\+9190000300\d\d$/);
    }
    expect(new Set(contacts.map((x) => x.data.portal_key)).size).toBe(contacts.length);
  });
  it("gives each client one to three projects with stages, and items in every status", async () => {
    const today = boot.today;
    const [projects, stages, items] = await Promise.all([all<Project>(t.owner, "project"), all<Stage>(t.owner, "stage"), all<Item>(t.owner, "item")]);
    const perClient = new Map<string, number>();
    for (const p of projects) perClient.set(p.parent_id!, (perClient.get(p.parent_id!) ?? 0) + 1);
    expect(perClient.size).toBe(4);
    for (const n of perClient.values()) expect(n >= 1 && n <= 3, `${n} projects`).toBe(true);
    for (const p of projects) {
      const mine = items.filter((i) => i.parent_id === p.id);
      expect(stages.filter((s) => s.parent_id === p.id).length, p.title).toBeGreaterThanOrEqual(3);
      expect(mine.length, p.title).toBeGreaterThan(0);
      expect(p.data.progress, p.title).toBe(progressOf(mine));
      expect(p.data.fee, p.title).toBeGreaterThan(0);
      for (const i of mine) expect(stages.find((s) => s.id === i.ref_id)?.parent_id, i.title).toBe(p.id);
    }
    expect(new Set(items.map((i) => i.status))).toEqual(new Set(["not_started", "working", "stuck", "waiting_client", "review", "done"]));
    expect(new Set(stages.map((s) => s.data.colour)).size).toBeGreaterThanOrEqual(6);
    const overdue = items.filter((i) => i.status !== "done" && i.data.due < today);
    const thisWeek = items.filter((i) => i.status !== "done" && i.data.due >= today && i.data.due <= addDays(today, 6));
    expect(overdue.length).toBeGreaterThanOrEqual(3);
    expect(thisWeek.length).toBeGreaterThanOrEqual(5);
    expect(items.some((i) => i.data.show_client) && items.some((i) => !i.data.show_client)).toBe(true);
    for (const i of items) expect(Boolean(i.data.done_at), i.title).toBe(i.status === "done");
    expect(JSON.stringify([projects, items])).not.toMatch(/flooring|sport/i);
  });
});
describe("Studio OS records by role", () => {
  const { env } = studioEnv();
  let t: Record<Role, Browser>;
  let saffron: Rec<Client>;
  beforeAll(async () => {
    t = await team(env);
    saffron = await findClient(t.owner, "Saffron Table");
  });
  it("lets owners and account managers create, read, change and delete client work, with fees", async () => {
    for (const role of ["owner", "manager"] as const) {
      const b = t[role];
      const client = must(await b.post<Rec<{ status: string }>>("/api/r/client", { name: `Test client for ${role}`, city: "Mysuru" }), 201);
      expect(client.data.status).toBe("onboarding");
      const contact = must(await b.post<Rec<Contact>>("/api/r/contact", { client_id: client.id, name: "Asha Test", email: "asha@test.example" }), 201);
      expect(contact.data.client_name).toBe(`Test client for ${role}`);
      const project = must(await b.post<Rec<Project>>("/api/r/project", { client_id: client.id, name: "Website", service: "website", fee: 5_000_000 }), 201);
      expect(project.data.fee).toBe(5_000_000);
      expect(project.data.progress).toBe(0);
      const stage = must(await b.post<Rec<Stage>>("/api/r/stage", { project_id: project.id, name: "Design", colour: "green" }), 201);
      const item = must(await b.post<Rec<Item>>("/api/r/item", { project_id: project.id, stage_id: stage.id, title: "Home page", owner: "u_demo_member", due: "2027-01-15" }), 201);
      expect(item.data.project_name).toBe("Website");
      expect(must(await b.get<Rec<Project>>(`/api/r/project/${project.id}`)).data.fee).toBe(5_000_000);
      expect(must(await b.patch<Rec<Project>>(`/api/r/project/${project.id}`, { fee: 6_000_000, status: "active" })).data.fee).toBe(6_000_000);
      expect(must(await b.patch<Rec>(`/api/r/client/${client.id}`, { city: "Mangaluru" })).data.city).toBe("Mangaluru");
      must(await b.del(`/api/r/item/${item.id}`));
      must(await b.del(`/api/r/stage/${stage.id}`));
      must(await b.del(`/api/r/project/${project.id}`));
      must(await b.del(`/api/r/contact/${contact.id}`));
      must(await b.del(`/api/r/client/${client.id}`));
      expect((await b.get(`/api/r/client/${client.id}`)).status).toBe(404);
    }
  });
  it("lets team members work on boards but never see fees or change clients", async () => {
    const m = t.member;
    const projects = await all<Project>(m, "project");
    expect(projects.length).toBeGreaterThan(5);
    for (const p of projects) {
      expect(p.data, p.title).not.toHaveProperty("fee");
      expect(p.amount, p.title).toBeNull();
    }
    const web = await findProject(m, "Website rebuild", saffron.id);
    const one = await m.get<Rec<Project>>(`/api/r/project/${web.id}`);
    expect(one.status).toBe(200);
    expect(one.text).not.toMatch(/"fee"/);
    expect((await m.get("/api/export/project")).text).not.toMatch(/Fee|18000000/);
    // Clients: view only.
    expect((await findClient(m, "Saffron Table")).title).toBe("Saffron Table");
    expect((await m.post("/api/r/client", { name: "Not allowed" })).status).toBe(403);
    expect((await m.patch(`/api/r/client/${saffron.id}`, { city: "Mumbai" })).status).toBe(403);
    expect((await m.del(`/api/r/client/${saffron.id}`)).status).toBe(403);
    expect((await m.post("/api/r/contact", { client_id: saffron.id, name: "Not allowed" })).status).toBe(403);
    // Projects: edit, but a fee in their write is ignored.
    const design = await findStage(m, "Design", web.id);
    const item = must(await m.post<Rec<Item>>("/api/r/item", { project_id: web.id, stage_id: design.id, title: "Footer design", owner: "u_demo_member" }), 201);
    expect(must(await m.patch<Rec<Item>>(`/api/r/item/${item.id}`, { status: "working" })).status).toBe("working");
    must(await m.patch(`/api/r/project/${web.id}`, { fee: 1, summary: "Changed by a team member." }));
    expect(must(await t.owner.get<Rec<Project>>(`/api/r/project/${web.id}`)).data.fee).toBe(18_000_000);
    must(await m.del(`/api/r/item/${item.id}`));
    // No proposals or billing.
    expect((await m.get("/api/r/proposal")).status).toBe(403);
    expect((await m.get("/api/r/invoice")).status).toBe(403);
  });
  it("keeps playbooks to admins and the notification log to Studio OS", async () => {
    expect((await t.member.get("/api/r/playbook")).status).toBe(200);
    expect((await t.manager.post("/api/r/playbook", { service: "seo", name: "Our SEO" })).status).toBe(403);
    expect((await t.owner.post("/api/r/playbook", { service: "seo", name: "Our SEO" })).status).toBe(201);
    const n = await t.owner.post("/api/r/notification", { client_id: saffron.id, kind: "reply", subject: "Hello", status: "sent" });
    expect(n.status).toBe(403);
  });
});
describe("Fields only Studio OS sets", () => {
  const { env } = studioEnv();
  let t: Record<Role, Browser>;
  let clientId: string;
  beforeAll(async () => {
    t = await team(env);
    clientId = (await findClient(t.owner, "Indigo Loom")).id;
  });
  it("ignores them in generic writes", async () => {
    const b = t.owner;
    const contact = must(await b.post<Rec<Contact>>("/api/r/contact", { client_id: clientId, name: "Nisha Test", portal_key: "chosen-key", last_seen: "2026-01-01T00:00:00Z", client_name: "Someone else" }), 201);
    expect(contact.data.portal_key).toMatch(/^[0-9a-f]{24}$/);
    expect(contact.data.last_seen).toBe("");
    expect(contact.data.client_name).toBe("Indigo Loom");
    expect(must(await b.patch<Rec<Contact>>(`/api/r/contact/${contact.id}`, { portal_key: "chosen-key", title: "Buyer" })).data.portal_key).toBe(contact.data.portal_key);
    const project = await findProject(b, "Brand identity refresh", clientId);
    const p = must(await b.patch<Rec<Project>>(`/api/r/project/${project.id}`, { progress: 99, playbook: "x", last_invoiced: "2026-12" }));
    expect([p.data.progress, p.data.playbook, p.data.last_invoiced]).toEqual([project.data.progress, "", ""]);
    const item = await findItem(b, "Typography pairing", project.id);
    expect(must(await b.patch<Rec<Item>>(`/api/r/item/${item.id}`, { done_at: "2026-01-01T00:00:00Z" })).data.done_at).toBe("");
    const d = must(await b.post<Rec<{ state: string; versions: unknown[]; approved_name: string }>>("/api/r/deliverable", { project_id: project.id, title: "Logo", state: "approved", approved_name: "Kavya", versions: [{ n: 1 }] }), 201);
    expect([d.data.state, d.data.approved_name, d.data.versions]).toEqual(["draft", "", []]);
    const tk = must(await b.post<Rec<{ number: string; opened_by_name: string }>>("/api/r/ticket", { client_id: clientId, title: "Fix the footer", number: "SR-9999", opened_by_name: "Someone" }), 201);
    expect([tk.data.number, tk.data.opened_by_name]).toEqual(["SR-0001", ""]);
    const pr = must(await b.post<Rec<{ number: string; accepted: unknown }>>("/api/r/proposal", { client_id: clientId, title: "Store phase two", number: "PR-0500", accepted: { name: "Kavya" } }), 201);
    expect([pr.data.number, pr.data.accepted]).toEqual(["PR-0001", null]);
    const th = must(await b.post<Rec<{ team_unread: number; reads: unknown }>>("/api/r/thread", { client_id: clientId, subject: "Hello", team_unread: 5, reads: { x: 1 } }), 201);
    expect([th.data.team_unread, th.data.reads]).toEqual([0, {}]);
    const post = must(await b.post<Rec<{ author_kind: string; internal: boolean }>>("/api/r/post", { thread_id: th.id, body: "Hi", author_kind: "client", internal: true }), 201);
    expect([post.data.author_kind, post.data.internal]).toEqual(["team", false]);
  });
});
describe("The board's rules", () => {
  const { env } = studioEnv();
  let t: Record<Role, Browser>;
  let clientId: string;
  beforeAll(async () => {
    t = await team(env);
    clientId = (await findClient(t.owner, "Brightpath Learning")).id;
  });
  const progressOfProject = async (b: Browser, id: string) => must(await b.get<Rec<Project>>(`/api/r/project/${id}`)).data.progress;
  it("works out progress whenever items change, and sets done_at when an item is done", async () => {
    const b = t.member;
    const project = must(await t.manager.post<Rec<Project>>("/api/r/project", { client_id: clientId, name: "Parent app", service: "other", status: "active" }), 201);
    expect(project.data.progress).toBe(0);
    const stage = must(await b.post<Rec<Stage>>("/api/r/stage", { project_id: project.id, name: "Build" }), 201);
    const ids: string[] = [];
    for (const title of ["One", "Two", "Three", "Four"]) ids.push(must(await b.post<Rec<Item>>("/api/r/item", { project_id: project.id, stage_id: stage.id, title }), 201).id);
    expect(await progressOfProject(b, project.id)).toBe(0);
    const done = must(await b.patch<Rec<Item>>(`/api/r/item/${ids[0]}`, { status: "done" }));
    expect(Date.parse(done.data.done_at)).toBeGreaterThan(Date.now() - 60_000);
    expect(await progressOfProject(b, project.id)).toBe(25);
    // Saving it again keeps the time it was done.
    expect(must(await b.patch<Rec<Item>>(`/api/r/item/${ids[0]}`, { status: "done", title: "One (checked)" })).data.done_at).toBe(done.data.done_at);
    must(await b.post("/api/r/item", { project_id: project.id, stage_id: stage.id, title: "Five", status: "done" }), 201);
    expect(await progressOfProject(b, project.id)).toBe(40);
    const back = must(await b.patch<Rec<Item>>(`/api/r/item/${ids[0]}`, { status: "review" }));
    expect(back.data.done_at).toBe("");
    expect(await progressOfProject(b, project.id)).toBe(20);
    for (const id of ids) must(await b.del(`/api/r/item/${id}`));
    expect(await progressOfProject(b, project.id)).toBe(100);
    const five = (await all<Item>(b, "item", project.id))[0]!;
    must(await b.del(`/api/r/item/${five.id}`));
    expect(await progressOfProject(b, project.id)).toBe(0);
  });
  it("keeps each item on a stage of its own project", async () => {
    const b = t.member;
    const crm = await findProject(b, "CRM set-up for admissions", clientId);
    const ai = await findProject(b, "AI OS rollout", clientId);
    const aiStage = await findStage(b, "Audit", ai.id);
    const bad = await b.post("/api/r/item", { project_id: crm.id, stage_id: aiStage.id, title: "Wrong stage" });
    expect(bad.status).toBe(400);
    expect(bad.json.field).toBe("stage_id");
    // Moving an item to another project (and one of its stages) works both projects out again.
    const item = await findItem(b, "Audit of enquiry replies", ai.id);
    const before = [crm.data.progress, ai.data.progress];
    must(await b.patch(`/api/r/item/${item.id}`, { project_id: crm.id, stage_id: (await findStage(b, "Discovery", crm.id)).id }));
    const after = [await progressOfProject(b, crm.id), await progressOfProject(b, ai.id)];
    expect(after[0]).toBeGreaterThan(before[0]!);
    expect(after[1]).toBeLessThan(before[1]!);
  });
  it("refuses to delete a client while it has projects, or a stage while it has items", async () => {
    const b = t.owner;
    const r = await b.del(`/api/r/client/${clientId}`);
    expect(r.status).toBe(409);
    expect(r.text).toMatch(/projects/);
    expect((await b.get(`/api/r/client/${clientId}`)).status).toBe(200);
    const crm = await findProject(b, "CRM set-up for admissions", clientId);
    expect((await b.del(`/api/r/stage/${(await findStage(b, "Training", crm.id)).id}`)).status).toBe(409);
    // Without projects it goes, with its contacts.
    for (const p of await all(b, "project", clientId)) must(await b.del(`/api/r/project/${p.id}`));
    expect(await all(b, "item", crm.id)).toEqual([]);
    must(await b.del(`/api/r/client/${clientId}`));
    expect((await all(b, "contact")).filter((c) => c.parent_id === clientId)).toEqual([]);
  });
  it("cancels portal keys when a contact loses access or their client leaves", async () => {
    const b = t.owner;
    const saffron = await findClient(b, "Saffron Table");
    const rohan = await findContact(b, "Rohan Deshpande", saffron.id);
    const off = must(await b.patch<Rec<Contact>>(`/api/r/contact/${rohan.id}`, { portal: false }));
    expect(off.data.portal_key).not.toBe(rohan.data.portal_key);
    const aditi = await findContact(b, "Aditi Kulkarni", saffron.id);
    must(await b.patch(`/api/r/client/${saffron.id}`, { status: "left" }));
    expect((await findContact(b, "Aditi Kulkarni", saffron.id)).data.portal_key).not.toBe(aditi.data.portal_key);
  });
});
describe("notify()", () => {
  const { env } = studioEnv({ MAIL: { send: async () => { throw new Error("notify() must not send anything"); } } as never });
  let t: Record<Role, Browser>;
  beforeAll(async () => {
    t = await team(env);
  });
  it("writes one record per contact, queued or skipped with the reason, and sends nothing", async () => {
    const indigo = await findClient(t.owner, "Indigo Loom");
    const out = await notify(env, { client_id: indigo.id, to: "all", kind: "approval_needed", subject: "Logo concepts are ready", text: "Please take a look.", link: "/p/studio", entity: "item", entity_id: "ite_x" });
    expect(out.map((n) => [n.data.contact_name, n.data.channel, n.status, n.data.error])).toEqual([
      ["Arjun Mehta", "", "skipped", "They chose not to get messages."],
      ["Kavya Rathore", "whatsapp", "queued", ""],
    ]);
    expect(out[1]!.data).toMatchObject({ client_id: indigo.id, kind: "approval_needed", subject: "Logo concepts are ready", body: "Please take a look.", link: "/p/studio", entity: "item", entity_id: "ite_x" });
    const log = await all(t.member, "notification", indigo.id);
    expect(log.length).toBe(2);
  });
  it("reaches only approvers, or only the chosen contacts of that client", async () => {
    const bp = await findClient(t.owner, "Brightpath Learning");
    const approvers = await notify(env, { client_id: bp.id, to: "approvers", kind: "report_ready", subject: "Your report", text: "It's ready." });
    expect(approvers.map((n) => n.data.contact_name).sort()).toEqual(["Lakshmi Narayan", "Suresh Iyer"]);
    const farhan = await findContact(t.owner, "Farhan Khan", bp.id);
    const other = await findContact(t.owner, "Aditi Kulkarni");
    const chosen = await notify(env, { client_id: bp.id, to: [farhan.id, other.id], kind: "reply", subject: "A reply", text: "Hello." });
    expect(chosen.map((n) => [n.data.contact_name, n.data.channel, n.status])).toEqual([["Farhan Khan", "whatsapp", "queued"]]);
  });
  it("skips contacts without an address for their channel, and removed contacts", async () => {
    const b = t.owner;
    const gl = await findClient(b, "Greenleaf Organics");
    const pooja = await findContact(b, "Pooja Reddy", gl.id);
    must(await b.patch(`/api/r/contact/${pooja.id}`, { email: "" }));
    const vikram = await findContact(b, "Vikram Rao", gl.id);
    must(await b.patch(`/api/r/contact/${vikram.id}`, { status: "removed" }));
    const out = await notify(env, { client_id: gl.id, to: "all", kind: "invoice", subject: "Invoice", text: "Here it is." });
    expect(out.map((n) => [n.data.contact_name, n.status, n.data.error])).toEqual([["Pooja Reddy", "skipped", "There's no email address."]]);
  });
});
