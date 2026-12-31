// Studio OS's Clients board and client page (task 4b): the board's rows,
// a client's page, status changes, and contacts through the API, which
// never show a portal key. Team members see clients but can't change them.
import { beforeAll, describe, expect, it } from "vitest";
import { must, studioEnv, team, type Browser, type Role } from "./helpers.ts";
interface Row {
  id: string;
  name: string;
  status: string;
  colour: string;
  manager: string;
  services: string[];
  progress: number;
  next_due: string;
  waiting: { us: number; client: number };
  contacts: number;
  portal: number;
  projects: number;
}
interface ContactView {
  id: string;
  name: string;
  title: string;
  email: string;
  phone: string;
  can_approve: boolean;
  portal: boolean;
  notify: string;
  digest: string;
  status: string;
}
interface Page {
  client: Record<string, unknown> & { id: string; name: string; status: string };
  contacts: ContactView[];
  projects: (Record<string, unknown> & { id: string; name: string; progress: number; current_stage: { name: string } | null; next_due: string; fee?: number })[];
  rights: { edit: boolean; clients: boolean; billing: boolean };
}
const C = "cli_demo_saffron";
describe("Studio OS clients", () => {
  const { env } = studioEnv();
  let t: Record<Role, Browser>;
  beforeAll(async () => {
    t = await team(env);
  });
  it("shows every client on the board with what its projects and contacts give", async () => {
    const b = must(await t.member.get<{ clients: Row[]; people: { id: string }[]; rights: Page["rights"] }>("/api/studio/clients"));
    expect(b.clients.map((r) => r.name).sort()).toEqual(["Brightpath Learning", "Greenleaf Organics", "Indigo Loom", "Saffron Table"]);
    const saffron = b.clients.find((r) => r.id === C)!;
    expect(saffron.services).toEqual(["website", "seo", "marketing"]);
    expect(saffron.manager).toBe("u_demo_manager");
    expect(saffron.contacts).toBe(3);
    expect(saffron.portal).toBe(2);
    expect(saffron.progress).toBeGreaterThan(0);
    expect(saffron.progress).toBeLessThan(100);
    expect(saffron.next_due).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(saffron.waiting.us + saffron.waiting.client).toBeGreaterThan(0);
    expect(b.clients.find((r) => r.name === "Greenleaf Organics")!.status).toBe("paused");
    expect(b.people.length).toBe(3);
    expect(b.rights).toEqual({ edit: true, clients: false, billing: false });
    expect(JSON.stringify(b)).not.toContain("portal_key");
  });
  it("gives a client's page with contacts and project cards, fees only with Billing", async () => {
    const owner = must(await t.owner.get<Page>(`/api/studio/clients/${C}`));
    expect(owner.client).toMatchObject({ id: C, name: "Saffron Table" });
    expect(owner.contacts.map((x) => x.name)).toEqual(["Aditi Kulkarni", "Meera Joshi", "Rohan Deshpande"]);
    expect(owner.projects.map((p) => p.name).sort()).toEqual(["Local SEO", "Social media and ads", "Website rebuild"].sort());
    const web = owner.projects.find((p) => p.id === "pro_demo_saffron_web")!;
    expect(web.current_stage?.name).toBeTruthy();
    expect(web.next_due).toMatch(/^\d{4}-/);
    expect(typeof web.fee).toBe("number");
    const member = must(await t.member.get<Page>(`/api/studio/clients/${C}`));
    expect(member.projects.some((p) => "fee" in p)).toBe(false);
    expect(member.rights.clients).toBe(false);
    for (const page of [owner, member]) expect(JSON.stringify(page)).not.toContain("portal_key");
    expect((await t.owner.get("/api/studio/clients/cli_nope")).status).toBe(404);
  });
  it("changes a client's status in place, and only for roles that can edit clients", async () => {
    const r = must(await t.manager.patch<{ client: { status: string } }>(`/api/studio/clients/${C}`, { status: "active", city: "Pune" }));
    expect(r.client.status).toBe("active");
    expect((await t.member.patch(`/api/studio/clients/${C}`, { status: "paused" })).status).toBe(403);
    expect((await t.manager.patch(`/api/studio/clients/${C}`, { status: "gone" })).status).toBe(400);
    expect((await t.manager.patch(`/api/studio/clients/${C}`, { name: "  " })).status).toBe(400);
  });
  it("adds, changes and removes contacts, never showing their portal key", async () => {
    const added = must(await t.manager.post<{ contact: ContactView & Record<string, unknown> }>(`/api/studio/clients/${C}/contacts`, { name: "Nisha Pillai", title: "Brand manager", email: "nisha@saffrontable.example", phone: "+91 90000 30050", can_approve: true, portal: true, notify: "email", digest: "daily", portal_key: "mine", status: "removed" }), 201);
    expect(added.contact).toMatchObject({ name: "Nisha Pillai", can_approve: true, portal: true, notify: "email", digest: "daily", status: "active" });
    expect("portal_key" in added.contact).toBe(false);
    // It has a key of its own (not the one sent), kept inside.
    const key = async () => (await env.DB.prepare("SELECT json_extract(data, '$.portal_key') AS k FROM records WHERE id = ?").bind(added.contact.id).first<{ k: string }>())!.k;
    const k1 = await key();
    expect(k1).toMatch(/^[0-9a-f]{24}$/);
    const changed = must(await t.manager.patch<{ contact: ContactView & Record<string, unknown> }>(`/api/studio/clients/${C}/contacts/${added.contact.id}`, { title: "Head of brand", portal: false }));
    expect(changed.contact).toMatchObject({ title: "Head of brand", portal: false });
    expect("portal_key" in changed.contact).toBe(false);
    // Turning the portal off gives a new key, so old links stop.
    expect(await key()).not.toBe(k1);
    expect((await t.manager.post(`/api/studio/clients/${C}/contacts`, { name: "" })).status).toBe(400);
    expect((await t.manager.post(`/api/studio/clients/${C}/contacts`, { name: "Bad Email", email: "nope" })).status).toBe(400);
    // Team members can't add, change or remove contacts.
    expect((await t.member.post(`/api/studio/clients/${C}/contacts`, { name: "Someone" })).status).toBe(403);
    expect((await t.member.patch(`/api/studio/clients/${C}/contacts/${added.contact.id}`, { title: "x" })).status).toBe(403);
    expect((await t.member.del(`/api/studio/clients/${C}/contacts/${added.contact.id}`)).status).toBe(403);
    // A contact of another client is a 404 here.
    expect((await t.manager.patch(`/api/studio/clients/${C}/contacts/con_demo_indigo_1`, { title: "x" })).status).toBe(404);
    // Removing keeps them as Removed (for the log) and off the page.
    const k2 = await key();
    must(await t.manager.del(`/api/studio/clients/${C}/contacts/${added.contact.id}`));
    expect(await key()).not.toBe(k2);
    const page = must(await t.manager.get<Page>(`/api/studio/clients/${C}`));
    expect(page.contacts.some((x) => x.id === added.contact.id)).toBe(false);
    expect((await t.manager.patch(`/api/studio/clients/${C}/contacts/${added.contact.id}`, { title: "x" })).status).toBe(404);
  });
  it("sets every contact's new portal key when the client leaves", async () => {
    const keys = async () => (await env.DB.prepare("SELECT id, json_extract(data, '$.portal_key') AS k FROM records WHERE entity = 'contact' AND parent_id = ? ORDER BY id").bind("cli_demo_greenleaf").all<{ id: string; k: string }>()).results;
    const before = await keys();
    must(await t.owner.patch(`/api/studio/clients/cli_demo_greenleaf`, { status: "left" }));
    const after = await keys();
    expect(after.map((x) => x.id)).toEqual(before.map((x) => x.id));
    for (const [i, x] of after.entries()) expect(x.k).not.toBe(before[i]!.k);
  });
});
