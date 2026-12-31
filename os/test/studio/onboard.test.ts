// Task 8b: the new-client wizard's API (POST /api/studio/onboard) and the
// playbooks owners edit in Settings (/api/studio/onboard/playbooks).
import { beforeEach, describe, expect, it } from "vitest";
import type { Rec } from "../../shared/schema.ts";
import { PLAYBOOKS, playbookFor, type Playbook } from "../../shared/products/studio/playbooks.ts";
import { addDays } from "../../shared/dates.ts";
import type { Env } from "../../worker/env.ts";
import type { Client, Contact, Item, Project, Stage } from "../../worker/products/studio/core.ts";
import { DEMO_TEAM } from "../../worker/products/studio/seed.ts";
import { all, must, studioEnv, team, type Browser, type Role } from "./helpers.ts";

interface Created {
  id: string;
  name: string;
  counts: Record<"contacts" | "projects" | "stages" | "items" | "deliverables" | "requests" | "access", number>;
  projects: { id: string; name: string; service: string }[];
}
interface Invalid {
  error: string;
  field: string;
  errors: { field: string; message: string }[];
}
interface InUse {
  service: string;
  label: string;
  source: "built_in" | "saved";
  id: string | null;
  playbook: Playbook;
  counts: Record<string, number>;
  errors: { field: string; message: string }[];
}

type Sql = { sql: string; args: unknown[] };
/** The install's database, with every query passed to `watch` first (which may throw to make that query fail). */
function watched(env: Env, watch: (q: Sql) => void): void {
  const real = env.DB;
  type St = { bind: (...a: unknown[]) => St; first: (c?: string) => Promise<unknown>; all: () => Promise<unknown>; run: () => Promise<unknown> };
  const wrap = (st: St, sql: string, args: unknown[]): St => ({
    bind: (...a) => wrap(st.bind(...a), sql, a),
    first: (col) => (watch({ sql, args }), st.first(col)),
    all: () => (watch({ sql, args }), st.all()),
    run: () => (watch({ sql, args }), st.run()),
  });
  env.DB = { prepare: (sql: string) => wrap(real.prepare(sql) as unknown as St, sql, []), batch: (list: unknown[]) => real.batch(list as never) } as unknown as D1Database;
}

/** A made-up client with two people and two services. */
function sample(today: string, extra: Record<string, unknown> = {}) {
  return {
    client: { name: "Monsoon Ceramics", industry: "Handmade tableware", city: "Kochi", website: "monsoonceramics.example", manager: DEMO_TEAM.manager, status: "onboarding" },
    contacts: [
      { name: "Meera Pillai", title: "Founder", email: "meera@monsoonceramics.example", phone: "+91 90000 30091", can_approve: true, portal: true, notify: "email" },
      { name: "Joseph Thomas", title: "Studio manager", email: "", phone: "+91 90000 30092", can_approve: false, portal: false, notify: "whatsapp" },
    ],
    services: [
      { service: "website", start: today, billing: "one_time", fee: 18_000_000, lead: DEMO_TEAM.owner },
      { service: "seo", start: addDays(today, 7), billing: "monthly", fee: 3_500_000 },
    ],
    ...extra,
  };
}

/** How many records of each kind exist, deleted or not. */
function census(db: ReturnType<typeof studioEnv>["db"]): Record<string, number> {
  const rows = db.prepare("SELECT entity, COUNT(*) AS n FROM records GROUP BY entity").all() as { entity: string; n: number }[];
  return Object.fromEntries(rows.map((r) => [r.entity, Number(r.n)]));
}

let env: Env;
let db: ReturnType<typeof studioEnv>["db"];
let t: Record<Role, Browser>;
let today: string;
beforeEach(async () => {
  ({ env, db } = studioEnv());
  t = await team(env);
  today = must(await t.owner.get<{ today: string }>("/api/boot")).today;
});

describe("onboarding a client", () => {
  it("creates exactly the client, its contacts and a project per service, built from the playbooks", async () => {
    const before = census(db);
    const r = must(await t.manager.post<Created>("/api/studio/onboard", sample(today)), 201);
    const web = PLAYBOOKS.find((p) => p.service === "website")!;
    const seo = PLAYBOOKS.find((p) => p.service === "seo")!;
    const items = (p: Playbook) => p.stages.reduce((n, s) => n + s.items.length, 0);
    // Website and SEO both ask for Search Console and the site's hosting: the client's checklist lists each once.
    const access = new Set([...web.access, ...seo.access].map((a) => `${a.system}|${a.what}`)).size;
    expect(access).toBeLessThan(web.access.length + seo.access.length);
    expect(r.counts).toEqual({ contacts: 2, projects: 2, stages: web.stages.length + seo.stages.length, items: items(web) + items(seo), deliverables: web.deliverables.length + seo.deliverables.length, requests: web.requests.length + seo.requests.length, access });

    // Nothing else was made: the new records are exactly the counts.
    const after = census(db);
    const grew = (k: string) => (after[k] ?? 0) - (before[k] ?? 0);
    expect({ client: grew("client"), contact: grew("contact"), project: grew("project"), stage: grew("stage"), item: grew("item"), deliverable: grew("deliverable"), request: grew("request"), access: grew("access") }).toEqual({
      client: 1,
      contact: 2,
      project: 2,
      stage: r.counts.stages,
      item: r.counts.items,
      deliverable: r.counts.deliverables,
      request: r.counts.requests,
      access: r.counts.access,
    });
    for (const k of Object.keys(after)) if (!["client", "contact", "project", "stage", "item", "deliverable", "request", "access"].includes(k)) expect(grew(k), k).toBe(0);

    const client = must(await t.owner.get<Rec<Client>>(`/api/r/client/${r.id}`));
    expect(client.data).toMatchObject({ name: "Monsoon Ceramics", industry: "Handmade tableware", city: "Kochi", website: "https://monsoonceramics.example", manager: DEMO_TEAM.manager, status: "onboarding" });

    const people = await all<Contact>(t.owner, "contact", r.id);
    expect(people.map((p) => [p.data.name, p.data.can_approve, p.data.portal, p.data.notify, p.data.status, p.data.client_name])).toEqual([
      ["Joseph Thomas", false, false, "whatsapp", "active", "Monsoon Ceramics"],
      ["Meera Pillai", true, true, "email", "active", "Monsoon Ceramics"],
    ]);
    expect(people.find((p) => p.data.name === "Joseph Thomas")!.data.phone).toBe("+919000030092");
    // Each has its own portal key, which the answer never shows.
    for (const p of people) {
      expect(p.data.portal_key).toMatch(/^[0-9a-f]{24}$/);
      expect(JSON.stringify(r)).not.toContain(p.data.portal_key);
    }
    expect(new Set(people.map((p) => p.data.portal_key)).size).toBe(2);

    const projects = await all<Project>(t.owner, "project", r.id);
    expect(projects.map((p) => p.data.service).sort()).toEqual(["seo", "website"]);
    const website = projects.find((p) => p.data.service === "website")!;
    const search = projects.find((p) => p.data.service === "seo")!;
    expect(website.data).toMatchObject({ name: "Website design and development", billing: "one_time", status: "active", start: today, fee: 18_000_000, lead: DEMO_TEAM.owner, playbook: web.name, client_name: "Monsoon Ceramics" });
    // A one-time project is due on its last item's day; a monthly one carries on, and one starting later is still being planned.
    const webItems = await all<Item>(t.owner, "item", website.id);
    expect(website.data.due).toBe(webItems.map((i) => i.data.due).sort().at(-1));
    expect(search.data).toMatchObject({ name: "SEO", billing: "monthly", status: "planning", due: "", fee: 3_500_000, lead: DEMO_TEAM.manager, playbook: seo.name });

    // Stages in the playbook's order and colours; items in their stages, with their dates.
    const stages = await all<Stage>(t.owner, "stage", website.id);
    expect([...stages].sort((a, b) => a.data.order - b.data.order).map((s) => [s.data.name, s.data.colour, s.data.client_visible])).toEqual(web.stages.map((s) => [s.name, s.colour, true]));
    const kickoff = stages.find((s) => s.data.name === web.stages[0]!.name)!;
    const first = webItems.find((i) => i.data.title === web.stages[0]!.items[0]!.title)!;
    expect(first.data).toMatchObject({ stage_id: kickoff.id, start: today, due: addDays(today, web.stages[0]!.items[0]!.days - 1), show_client: web.stages[0]!.items[0]!.show_client, priority: web.stages[0]!.items[0]!.priority, owner: "", project_name: "Website design and development" });
    for (const it of webItems) expect(stages.some((s) => s.id === it.data.stage_id)).toBe(true);
    const seoItems = await all<Item>(t.owner, "item", search.id);
    expect(seoItems.map((i) => i.data.start).sort()[0]).toBe(addDays(today, 7));

    // Deliverables (drafts, linked to their items), requests (open, with due dates) and access (needed, on the client).
    const deliverables = await all<Record<string, unknown>>(t.owner, "deliverable", website.id);
    expect(deliverables.map((d) => d.data.title).sort()).toEqual(web.deliverables.map((d) => d.title).sort());
    for (const d of deliverables) {
      expect(d.data.state).toBe("draft");
      const named = web.deliverables.find((x) => x.title === d.data.title)!;
      expect(webItems.find((i) => i.id === d.data.item_id)?.data.title).toBe(named.item);
    }
    const requests = await all<Record<string, unknown>>(t.owner, "request", website.id);
    expect(requests.map((q) => [q.data.title, q.data.status, q.data.due]).sort()).toEqual(web.requests.map((q) => [q.title, "open", addDays(today, q.due)]).sort());
    const checklist = await all<Record<string, unknown>>(t.owner, "access", r.id);
    expect(checklist).toHaveLength(access);
    for (const a of checklist) {
      expect(a.data.status).toBe("needed");
      expect([website.id, search.id]).toContain(a.data.project_id);
      expect(String(a.data.how)).not.toMatch(/password/i);
    }
  });

  it("starts every project's progress at 0, with every item not started", async () => {
    const r = must(await t.owner.post<Created>("/api/studio/onboard", sample(today)), 201);
    for (const p of r.projects) {
      const project = must(await t.owner.get<Rec<Project>>(`/api/r/project/${p.id}`));
      expect(project.data.progress).toBe(0);
      const items = await all<Item>(t.owner, "item", p.id);
      expect(items.length).toBeGreaterThan(0);
      expect(items.every((i) => i.data.status === "not_started" && i.data.done_at === "")).toBe(true);
    }
    // Progress then follows the items, as on any board.
    const website = r.projects.find((p) => p.service === "website")!;
    const items = await all<Item>(t.owner, "item", website.id);
    must(await t.owner.patch(`/api/r/item/${items[0]!.id}`, { status: "done" }));
    expect(must(await t.owner.get<Rec<Project>>(`/api/r/project/${website.id}`)).data.progress).toBe(Math.round(100 / items.length));
  });

  it("can start a client with no services yet, and fills in sensible defaults", async () => {
    const r = must(await t.owner.post<Created>("/api/studio/onboard", { client: { name: "  Tidewater   Rentals " }, contacts: [{ name: "Asha Menon", email: "ASHA@tidewater.example" }] }), 201);
    expect(r.counts).toMatchObject({ contacts: 1, projects: 0, items: 0 });
    const client = must(await t.owner.get<Rec<Client>>(`/api/r/client/${r.id}`));
    expect(client.data).toMatchObject({ name: "Tidewater Rentals", status: "onboarding", manager: "", website: "" });
    const [asha] = await all<Contact>(t.owner, "contact", r.id);
    expect(asha!.data).toMatchObject({ email: "asha@tidewater.example", notify: "email", digest: "instant", can_approve: false, portal: false });
  });

  it("gives new clients a colour few others have", async () => {
    const r = must(await t.owner.post<Created>("/api/studio/onboard", { client: { name: "Tidewater Rentals" }, contacts: [{ name: "Asha Menon" }] }), 201);
    const clients = await all<Client>(t.owner, "client");
    const others = clients.filter((c) => c.id !== r.id).map((c) => c.data.colour);
    expect(others).not.toContain(clients.find((c) => c.id === r.id)!.data.colour);
  });

  it("checks without saving when asked (dryRun), with the same counts", async () => {
    const before = census(db);
    const check = must(await t.owner.post<{ ok: boolean; counts: Created["counts"]; projects: { service: string; stages: { name: string }[]; due: string; source: string }[] }>("/api/studio/onboard", { ...sample(today), dryRun: true }));
    expect(census(db)).toEqual(before);
    expect(check.ok).toBe(true);
    expect(check.projects.map((p) => [p.service, p.source])).toEqual([["website", "built_in"], ["seo", "built_in"]]);
    expect(check.projects[0]!.stages.map((s) => s.name)).toEqual(PLAYBOOKS[0]!.stages.map((s) => s.name));
    expect(check.projects[1]!.due).toBe("");
    const made = must(await t.owner.post<Created>("/api/studio/onboard", sample(today)), 201);
    expect(made.counts).toEqual(check.counts);
  });

  it("refuses bad input, naming the field, and saves nothing", async () => {
    const before = census(db);
    const base = sample(today);
    const cases: [string, Record<string, unknown>, string][] = [
      ["no name", { ...base, client: { ...base.client, name: " " } }, "client.name"],
      ["a client that exists", { ...base, client: { ...base.client, name: "saffron table" } }, "client.name"],
      ["a bad website", { ...base, client: { ...base.client, website: "not a website" } }, "client.website"],
      ["a manager not on the team", { ...base, client: { ...base.client, manager: "u_nobody" } }, "client.manager"],
      ["a new client that has left", { ...base, client: { ...base.client, status: "left" } }, "client.status"],
      ["a name too long", { ...base, client: { ...base.client, industry: "x".repeat(201) } }, "client.industry"],
      ["nobody", { ...base, contacts: [] }, "contacts"],
      ["a person with no name", { ...base, contacts: [{ ...base.contacts[0], name: "" }] }, "contacts[0].name"],
      ["a bad email", { ...base, contacts: [{ ...base.contacts[0], email: "meera@" }] }, "contacts[0].email"],
      ["email updates with no email", { ...base, contacts: [{ ...base.contacts[0], email: "" }] }, "contacts[0].email"],
      ["WhatsApp updates with no mobile", { ...base, contacts: [base.contacts[0], { ...base.contacts[1], phone: "" }] }, "contacts[1].phone"],
      ["a bad mobile", { ...base, contacts: [{ ...base.contacts[0], phone: "12" }] }, "contacts[0].phone"],
      ["the same email twice", { ...base, contacts: [base.contacts[0], { ...base.contacts[1], email: "Meera@monsoonceramics.example" }] }, "contacts[1].email"],
      ["an unknown way to send updates", { ...base, contacts: [{ ...base.contacts[0], notify: "pigeon" }] }, "contacts[0].notify"],
      ["an unknown service", { ...base, services: [{ service: "catering", start: today }] }, "services[0].service"],
      ["a service twice", { ...base, services: [base.services[0], { ...base.services[0] }] }, "services[1].service"],
      ["no start date", { ...base, services: [{ ...base.services[0], start: "" }] }, "services[0].start"],
      ["a start date years away", { ...base, services: [{ ...base.services[0], start: addDays(today, 900) }] }, "services[0].start"],
      ["a bad billing", { ...base, services: [{ ...base.services[0], billing: "weekly" }] }, "services[0].billing"],
      ["a fee in part paise", { ...base, services: [{ ...base.services[0], fee: 12.5 }] }, "services[0].fee"],
      ["a lead not on the team", { ...base, services: [{ ...base.services[0], lead: "u_nobody" }] }, "services[0].lead"],
    ];
    for (const [what, input, field] of cases) {
      const r = await t.owner.post<Invalid>("/api/studio/onboard", input);
      expect(r.status, what).toBe(400);
      expect(r.json.field, what).toBe(field);
      expect(r.json.errors.map((e) => e.field), what).toContain(field);
      expect(r.json.error.length, what).toBeGreaterThan(10);
    }
    // Every problem at once, each with its field.
    const many = await t.owner.post<Invalid>("/api/studio/onboard", { client: { name: "" }, contacts: [{ name: "" }], services: [{ service: "seo", start: "soon" }] });
    expect(many.json.errors.map((e) => e.field)).toEqual(["client.name", "contacts[0].name", "services[0].start"]);
    expect((await t.owner.call("POST", "/api/studio/onboard", undefined, { "content-type": "text/plain" })).status).toBe(415);
    expect(census(db)).toEqual(before);
  });

  it("is for owners and account managers: team members can't onboard", async () => {
    const r = await t.member.post("/api/studio/onboard", sample(today));
    expect(r.status).toBe(403);
    expect((await t.member.post("/api/studio/onboard", { ...sample(today), dryRun: true })).status).toBe(403);
    t.owner.signOut();
    expect((await t.owner.post("/api/studio/onboard", sample(today))).status).toBe(401);
    must(await t.manager.post("/api/studio/onboard", sample(today)), 201);
  });

  it("leaves nothing behind when a write fails part way", async () => {
    const before = census(db);
    const audits = Number((db.prepare("SELECT COUNT(*) AS n FROM audit").get() as { n: number }).n);
    // The first request write fails: by then the client, contacts, the website project, its stages, items and deliverables exist.
    let failed = false;
    watched(env, ({ sql, args }) => {
      if (!failed && sql.trimStart().startsWith("INSERT INTO records") && args[1] === "request") {
        failed = true;
        throw new Error("D1_ERROR: simulated failure");
      }
    });
    const r = await t.owner.post<Invalid>("/api/studio/onboard", sample(today));
    expect(failed).toBe(true);
    expect(r.status).toBe(500);
    expect(r.json.error).toMatch(/nothing was saved/);
    expect(census(db)).toEqual(before);
    // The audit trail says what happened.
    const last = db.prepare("SELECT action, entity, summary FROM audit ORDER BY rowid DESC LIMIT 1").get() as { action: string; entity: string; summary: string };
    expect(last).toMatchObject({ action: "delete", entity: "client" });
    expect(last.summary).toMatch(/Monsoon Ceramics: onboarding stopped part way/);
    expect(Number((db.prepare("SELECT COUNT(*) AS n FROM audit").get() as { n: number }).n)).toBeGreaterThan(audits);
    // And the same request works once the database does.
    must(await t.owner.post<Created>("/api/studio/onboard", sample(today)), 201);
  });

  it("stays within a Worker's database queries with seven services at once, and refuses every service at once", async () => {
    // Task 27: all 21 services at once are more than one request can make, so they're refused before anything is written.
    const before = census(db);
    const everything = await t.owner.post<Invalid>("/api/studio/onboard", { ...sample(today), services: PLAYBOOKS.map((p) => ({ service: p.service, start: today })) });
    expect(everything.status).toBe(400);
    expect(everything.json.field).toBe("services");
    expect(census(db)).toEqual(before);
    let n = 0;
    watched(env, () => void (n += 1));
    const services = ["website", "branding", "seo", "marketing", "crm", "ai_os", "other"].map((service) => ({ service, start: today }));
    const r = must(await t.owner.post<Created>("/api/studio/onboard", { ...sample(today), services }), 201);
    expect(r.counts.projects).toBe(7);
    // Workers Paid allows 1,000 D1 queries per request, the sign-in check included.
    expect(n).toBeLessThan(1000);
    expect(n).toBeGreaterThan(r.counts.items * 5);
  });

  it("refuses more than one request can make, before writing anything", async () => {
    // The largest copy validatePlaybook allows: 20 stages of 50 items.
    const big = playbookFor("other");
    big.stages = Array.from({ length: 20 }, (_, i) => ({ name: `Stage ${i + 1}`, colour: "blue" as const, items: Array.from({ length: 50 }, (_, j) => ({ title: `Task ${j + 1}`, start: i, days: 1, show_client: false, priority: "medium" as const })) }));
    big.deliverables = [];
    must(await t.owner.put("/api/studio/onboard/playbooks/other", big));
    const before = census(db);
    const r = await t.owner.post<Invalid>("/api/studio/onboard", { ...sample(today), services: [{ service: "other", start: today }] });
    expect(r.status).toBe(400);
    expect(r.json.field).toBe("services");
    expect(r.json.error).toMatch(/1000 board items/);
    expect(census(db)).toEqual(before);
  });
});

describe("playbooks in Settings", () => {
  /** The built-in SEO playbook with its first stage renamed and shortened, and one request of our own. */
  const editedSeo = (): Playbook => {
    const p = playbookFor("seo");
    p.name = "SEO, our way";
    p.stages[0]!.name = "Audit and set-up";
    p.stages[0]!.items = p.stages[0]!.items.slice(0, 3);
    // The set-up's deliverables came from items that are gone.
    p.deliverables = p.deliverables.filter((d) => d.stage === p.stages[1]!.name);
    p.requests = [{ title: "Your three main competitors", details: "The businesses you lose work to, with their websites.", due: 2 }];
    return p;
  };

  it("lists the playbook in use for every service", async () => {
    const r = must(await t.manager.get<{ playbooks: InUse[] }>("/api/studio/onboard/playbooks"));
    expect(r.playbooks.map((p) => [p.service, p.source])).toEqual(PLAYBOOKS.map((p) => [p.service, "built_in"]));
    const web = r.playbooks[0]!;
    expect(web).toMatchObject({ label: "Website design and development", id: null, errors: [] });
    expect(web.counts.items).toBe(PLAYBOOKS[0]!.stages.reduce((n, s) => n + s.items.length, 0));
    expect(web.playbook).toEqual(PLAYBOOKS[0]);
  });

  it("uses a saved copy for new projects, and the built-in one again once it's deleted", async () => {
    const saved = must(await t.owner.put<InUse>("/api/studio/onboard/playbooks/seo", editedSeo()));
    expect(saved).toMatchObject({ service: "seo", source: "saved", errors: [] });
    expect(saved.playbook.stages[0]!.name).toBe("Audit and set-up");
    const list = must(await t.owner.get<{ playbooks: InUse[] }>("/api/studio/onboard/playbooks")).playbooks;
    expect(list.find((p) => p.service === "seo")!.source).toBe("saved");
    expect(list.filter((p) => p.source === "saved")).toHaveLength(1);
    // Saving again changes the same copy.
    must(await t.owner.put<InUse>("/api/studio/onboard/playbooks/seo", { ...editedSeo(), name: "SEO, our way (2)" }));
    expect((await all<Playbook>(t.owner, "playbook")).filter((p) => p.data.service === "seo")).toHaveLength(1);

    const base = sample(today);
    const r = must(await t.manager.post<Created>("/api/studio/onboard", { ...base, services: [base.services[1]] }), 201);
    const project = must(await t.owner.get<Rec<Project>>(`/api/r/project/${r.projects[0]!.id}`));
    expect(project.data.playbook).toBe("SEO, our way (2)");
    const stages = (await all<Stage>(t.owner, "stage", project.id)).sort((a, b) => a.data.order - b.data.order);
    expect(stages[0]!.data.name).toBe("Audit and set-up");
    expect(await all(t.owner, "item", project.id)).toHaveLength(editedSeo().stages.reduce((n, s) => n + s.items.length, 0));
    const requests = await all<Record<string, unknown>>(t.owner, "request", project.id);
    expect(requests.map((q) => q.data.title)).toEqual(["Your three main competitors"]);

    // Back to the built-in one.
    const back = must(await t.owner.del<InUse & { removed: number }>("/api/studio/onboard/playbooks/seo"));
    expect(back).toMatchObject({ service: "seo", source: "built_in", removed: 1 });
    expect(must(await t.owner.del<{ removed: number }>("/api/studio/onboard/playbooks/seo")).removed).toBe(0);
    const again = must(await t.owner.post<Created>("/api/studio/onboard", { ...base, client: { ...base.client, name: "Monsoon Ceramics Two" }, services: [base.services[1]] }), 201);
    const p2 = must(await t.owner.get<Rec<Project>>(`/api/r/project/${again.projects[0]!.id}`));
    expect(p2.data.playbook).toBe(PLAYBOOKS.find((p) => p.service === "seo")!.name);
    // The project made from the saved copy keeps its board.
    expect((await all<Stage>(t.owner, "stage", project.id)).map((s) => s.data.name)).toContain("Audit and set-up");
  });

  it("refuses an edited copy with problems, naming each field, and saves nothing", async () => {
    const good = editedSeo();
    const cases: [string, unknown, string][] = [
      ["an unknown colour", { ...good, stages: [{ ...good.stages[0]!, colour: "gold" }, ...good.stages.slice(1)] }, "stages[0].colour"],
      ["no stages", { ...good, stages: [] }, "stages"],
      ["an item with no days", { ...good, stages: [{ ...good.stages[0]!, items: [{ ...good.stages[0]!.items[0]!, days: 0 }] }, ...good.stages.slice(1)] }, "stages[0].items[0].days"],
      ["a request for a password", { ...good, requests: [{ title: "Your login", details: "Send us the admin password.", due: 1 }] }, "requests[0].details"],
      ["a stage name too long for the board", { ...good, stages: [{ ...good.stages[0]!, name: "A".repeat(100) }, ...good.stages.slice(1)], deliverables: [] }, "stages[0].name"],
      ["an access line too long for the checklist", { ...good, access: [{ ...good.access[0]!, what: "Manager access ".repeat(15) }] }, "access[0].what"],
      ["another service's playbook", { ...good, service: "website" }, "service"],
    ];
    for (const [what, input, field] of cases) {
      const r = await t.owner.put<Invalid>("/api/studio/onboard/playbooks/seo", input);
      expect(r.status, what).toBe(400);
      expect(r.json.errors.map((e) => e.field), what).toContain(field);
    }
    expect((await t.owner.put("/api/studio/onboard/playbooks/catering", good)).status).toBe(404);
    expect(await all(t.owner, "playbook")).toHaveLength(0);
  });

  it("is for admins: account managers and team members can read it but not change it", async () => {
    expect((await t.member.get("/api/studio/onboard/playbooks")).status).toBe(200);
    for (const who of [t.manager, t.member]) {
      expect((await who.put("/api/studio/onboard/playbooks/seo", editedSeo())).status).toBe(403);
      expect((await who.del("/api/studio/onboard/playbooks/seo")).status).toBe(403);
    }
  });

  it("won't onboard with a saved copy that has problems, and says where to fix it", async () => {
    // A copy saved through the generic records API skips the checks.
    must(await t.owner.post("/api/r/playbook", { service: "seo", name: "Our SEO" }), 201);
    const seo = must(await t.owner.get<{ playbooks: InUse[] }>("/api/studio/onboard/playbooks")).playbooks.find((p) => p.service === "seo")!;
    expect(seo.source).toBe("saved");
    expect(seo.errors.map((e) => e.field)).toContain("stages");
    const base = sample(today);
    const r = await t.owner.post<Invalid>("/api/studio/onboard", { ...base, services: [base.services[1]] });
    expect(r.status).toBe(400);
    expect(r.json.field).toBe("services[0].service");
    expect(r.json.error).toMatch(/Settings → Playbooks/);
    // Saving a good copy replaces it.
    must(await t.owner.put("/api/studio/onboard/playbooks/seo", editedSeo()));
    expect((await all<Playbook>(t.owner, "playbook")).map((p) => p.data.name)).toEqual(["SEO, our way"]);
    must(await t.owner.post<Created>("/api/studio/onboard", { ...base, services: [base.services[1]] }), 201);
  });
});
