// Studio OS's project boards (task 5): the board's data in one call, item
// edits that keep progress and done_at right, bulk edits, stage rules, and
// what each role may do (a team member edits items but never sees fees).
import { beforeAll, describe, expect, it } from "vitest";
import { must, studioEnv, team, type Browser, type Role } from "./helpers.ts";
const P = "pro_demo_saffron_web";
const STAGE_1 = "sta_demo_saffron_web_1";
const STAGE_2 = "sta_demo_saffron_web_2";
interface Board {
  project: { id: string; name: string; progress: number; client_id: string; fee?: number | null; status: string };
  client: { id: string; name: string; colour: string };
  stages: { id: string; name: string; colour: string; order: number; client_visible: boolean }[];
  items: { id: string; stage_id: string; title: string; status: string; done_at: string; order: number; show_client: boolean; owner: string; due: string; start: string; priority: string }[];
  people: { id: string; name: string }[];
  rights: { edit: boolean; clients: boolean; billing: boolean };
  current_stage: string | null;
  today: string;
}
const board = async (b: Browser, id = P) => must(await b.get<Board>(`/api/studio/projects/${id}/board`));
describe("Studio OS project boards", () => {
  const { env } = studioEnv();
  let t: Record<Role, Browser>;
  beforeAll(async () => {
    t = await team(env);
  });
  it("sends a project's whole board in one call", async () => {
    const b = await board(t.owner);
    expect(b.project).toMatchObject({ id: P, name: "Website rebuild", client_id: "cli_demo_saffron" });
    expect(b.client).toMatchObject({ id: "cli_demo_saffron", name: "Saffron Table" });
    expect(b.stages.length).toBeGreaterThan(2);
    expect(b.stages.map((s) => s.order)).toEqual([...b.stages.map((s) => s.order)].sort((x, y) => x - y));
    expect(b.items.length).toBeGreaterThan(5);
    for (const it of b.items) expect(b.stages.some((s) => s.id === it.stage_id)).toBe(true);
    expect(b.people.map((p) => p.name).sort()).toEqual(["Kabir Rao", "Neelesh Jain", "Riya Sharma"]);
    expect(b.rights).toEqual({ edit: true, clients: true, billing: true });
    expect(typeof b.project.fee).toBe("number");
    expect(b.current_stage).toBeTruthy();
    // The project's progress is the share of its items done.
    const done = b.items.filter((i) => i.status === "done").length;
    expect(b.project.progress).toBe(Math.round((100 * done) / b.items.length));
  });
  it("lists every project for the Projects board, without fees for team members", async () => {
    const all = must(await t.owner.get<{ projects: { id: string; client_name: string; fee?: number }[] }>("/api/studio/projects"));
    expect(all.projects.length).toBe(9);
    expect(all.projects.find((p) => p.id === P)).toMatchObject({ client_name: "Saffron Table" });
    expect(all.projects.every((p) => typeof p.fee === "number")).toBe(true);
    const member = must(await t.member.get<{ projects: Record<string, unknown>[]; rights: Board["rights"] }>("/api/studio/projects"));
    expect(member.projects.length).toBe(9);
    expect(member.projects.some((p) => "fee" in p)).toBe(false);
    expect(JSON.stringify(member)).not.toContain('"fee"');
    expect(member.rights).toEqual({ edit: true, clients: false, billing: false });
    const mb = await board(t.member);
    expect("fee" in mb.project).toBe(false);
  });
  it("updates progress and done_at when an item's status changes", async () => {
    const before = await board(t.member);
    const open = before.items.find((i) => i.status !== "done")!;
    const r = must(await t.member.patch<{ item: Board["items"][number]; progress: number }>(`/api/studio/projects/${P}/items/${open.id}`, { status: "done" }));
    expect(r.item.status).toBe("done");
    expect(r.item.done_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const done = before.items.filter((i) => i.status === "done").length + 1;
    expect(r.progress).toBe(Math.round((100 * done) / before.items.length));
    expect((await board(t.owner)).project.progress).toBe(r.progress);
    const back = must(await t.member.patch<{ item: Board["items"][number]; progress: number }>(`/api/studio/projects/${P}/items/${open.id}`, { status: "working" }));
    expect(back.item.done_at).toBe("");
    expect(back.progress).toBe(before.project.progress);
  });
  it("edits owner, dates, priority and show to client in place, and ignores protected fields", async () => {
    const b = await board(t.owner);
    const it0 = b.items[0]!;
    const r = must(await t.member.patch<{ item: Board["items"][number] }>(`/api/studio/projects/${P}/items/${it0.id}`, { owner: "u_demo_member", start: "2027-01-04", due: "2027-01-09", priority: "critical", show_client: !it0.show_client, done_at: "2020-01-01T00:00:00Z", project_id: "pro_demo_indigo_brand" }));
    expect(r.item).toMatchObject({ owner: "u_demo_member", start: "2027-01-04", due: "2027-01-09", priority: "critical", show_client: !it0.show_client, done_at: it0.done_at });
    expect((await board(t.owner)).items.find((i) => i.id === it0.id)).toBeTruthy();
    // Bad values are refused with the field named.
    const bad = await t.member.patch<{ error: string; field: string }>(`/api/studio/projects/${P}/items/${it0.id}`, { status: "nonsense" });
    expect(bad.status).toBe(400);
    expect(bad.json.field).toBe("status");
    // An item on another project is a 404 here.
    const other = (await board(t.owner, "pro_demo_indigo_brand")).items[0]!;
    expect((await t.member.patch(`/api/studio/projects/${P}/items/${other.id}`, { status: "done" })).status).toBe(404);
  });
  it("adds items at the end of their stage, and only to this project's stages", async () => {
    const r = must(await t.member.post<{ item: Board["items"][number]; progress: number }>(`/api/studio/projects/${P}/items`, { stage_id: STAGE_1, title: "Check the booking widget on phones" }), 201);
    const b = await board(t.owner);
    const inStage = b.items.filter((i) => i.stage_id === STAGE_1);
    expect(inStage.at(-1)!.id).toBe(r.item.id);
    expect(r.item).toMatchObject({ status: "not_started", show_client: false, priority: "medium" });
    expect(r.progress).toBe(b.project.progress);
    expect((await t.member.post(`/api/studio/projects/${P}/items`, { stage_id: "sta_demo_indigo_brand_1", title: "Wrong stage" })).status).toBe(400);
    expect((await t.member.post(`/api/studio/projects/${P}/items`, { stage_id: STAGE_1, title: " " })).status).toBe(400);
    const gone = must(await t.member.del<{ ok: boolean; progress: number }>(`/api/studio/projects/${P}/items/${r.item.id}`));
    expect(gone.ok).toBe(true);
    expect((await board(t.owner)).items.some((i) => i.id === r.item.id)).toBe(false);
  });
  it("changes several items at once, and deletes them", async () => {
    const b = await board(t.owner);
    const picked = b.items.filter((i) => i.status !== "done").slice(0, 3).map((i) => i.id);
    const r = must(await t.member.post<{ items: Board["items"]; progress: number }>(`/api/studio/projects/${P}/items/bulk`, { ids: picked, patch: { status: "done", owner: "u_demo_manager", show_client: true } }));
    expect(r.items).toHaveLength(3);
    for (const it of r.items) expect(it).toMatchObject({ status: "done", owner: "u_demo_manager", show_client: true });
    expect(r.items.every((i) => i.done_at)).toBe(true);
    const after = await board(t.owner);
    expect(after.project.progress).toBe(r.progress);
    expect(r.progress).toBeGreaterThan(b.project.progress);
    // Moving to a stage puts them at its end.
    const away = after.items.filter((i) => i.stage_id !== STAGE_2).slice(0, 2).map((i) => i.id);
    const moved = must(await t.member.post<{ items: Board["items"] }>(`/api/studio/projects/${P}/items/bulk`, { ids: away, patch: { stage_id: STAGE_2 } }));
    const end = Math.max(...after.items.filter((i) => i.stage_id === STAGE_2).map((i) => i.order), -1);
    expect(moved.items.map((i) => i.order)).toEqual([end + 1, end + 2]);
    expect(moved.items.every((i) => i.stage_id === STAGE_2)).toBe(true);
    // Items from another project, a bad stage or nothing to change are refused.
    const other = (await board(t.owner, "pro_demo_indigo_brand")).items[0]!.id;
    expect((await t.member.post(`/api/studio/projects/${P}/items/bulk`, { ids: [picked[0], other], patch: { status: "stuck" } })).status).toBe(400);
    expect((await t.member.post(`/api/studio/projects/${P}/items/bulk`, { ids: picked, patch: { stage_id: "sta_demo_indigo_brand_1" } })).status).toBe(400);
    expect((await t.member.post(`/api/studio/projects/${P}/items/bulk`, { ids: picked, patch: { done_at: "x" } })).status).toBe(400);
    // Deleting.
    const del = must(await t.member.post<{ removed: string[]; progress: number }>(`/api/studio/projects/${P}/items/bulk`, { ids: picked, remove: true }));
    expect(del.removed).toEqual(picked);
    const left = await board(t.owner);
    expect(left.items.some((i) => picked.includes(i.id))).toBe(false);
    expect(left.project.progress).toBe(del.progress);
  });
  it("adds, renames, recolours, reorders and removes stages by the rules", async () => {
    const created = must(await t.member.post<{ stage: Board["stages"][number] }>(`/api/studio/projects/${P}/stages`, { name: "Extra checks", colour: "teal" }), 201);
    let b = await board(t.owner);
    expect(b.stages.at(-1)).toMatchObject({ id: created.stage.id, name: "Extra checks", colour: "teal", client_visible: true });
    const changed = must(await t.member.patch<{ stage: Board["stages"][number] }>(`/api/studio/projects/${P}/stages/${created.stage.id}`, { name: "Final checks", colour: "pink", client_visible: false }));
    expect(changed.stage).toMatchObject({ name: "Final checks", colour: "pink", client_visible: false });
    expect((await t.member.patch(`/api/studio/projects/${P}/stages/${created.stage.id}`, { colour: "rainbow" })).status).toBe(400);
    // Reorder: the new stage first.
    const ids = [created.stage.id, ...b.stages.filter((s) => s.id !== created.stage.id).map((s) => s.id)];
    const order = must(await t.member.post<{ stages: Board["stages"] }>(`/api/studio/projects/${P}/stages/order`, { ids }));
    expect(order.stages.map((s) => s.id)).toEqual(ids);
    b = await board(t.owner);
    expect(b.stages.map((s) => s.id)).toEqual(ids);
    // Every stage, once.
    expect((await t.member.post(`/api/studio/projects/${P}/stages/order`, { ids: ids.slice(1) })).status).toBe(400);
    // A stage with items can't go; an empty one can.
    const busy = await t.member.del<{ error: string }>(`/api/studio/projects/${P}/stages/${STAGE_2}`);
    expect(busy.status).toBe(409);
    expect(busy.json.error).toMatch(/item/);
    expect(must(await t.member.del<{ ok: boolean }>(`/api/studio/projects/${P}/stages/${created.stage.id}`)).ok).toBe(true);
    expect((await board(t.owner)).stages.some((s) => s.id === created.stage.id)).toBe(false);
    // Another project's stage is a 404 here.
    expect((await t.member.patch(`/api/studio/projects/${P}/stages/sta_demo_indigo_brand_1`, { name: "x" })).status).toBe(404);
  });
  it("lets account managers and owners change a project's fee, never team members", async () => {
    const r = must(await t.member.patch<{ project: Record<string, unknown> }>(`/api/studio/projects/${P}`, { name: "Website rebuild", fee: 1, progress: 99 }));
    expect("fee" in r.project).toBe(false);
    const owner = await board(t.owner);
    expect(owner.project.fee).not.toBe(1);
    expect(owner.project.progress).not.toBe(99);
    const m = must(await t.manager.patch<{ project: { fee: number; name: string } }>(`/api/studio/projects/${P}`, { fee: 250_000_00, name: "Website rebuild and booking" }));
    expect(m.project).toMatchObject({ fee: 250_000_00, name: "Website rebuild and booking" });
    expect((await t.member.patch(`/api/studio/projects/${P}`, { name: "" })).status).toBe(400);
  });
  it("refuses people without the right role, and anyone signed out", async () => {
    const anon = studioEnv();
    const { browser } = await import("../harness.ts");
    const out = browser(anon.env);
    expect((await out.get(`/api/studio/projects/${P}/board`)).status).toBe(401);
    expect((await out.post(`/api/studio/projects/${P}/items`, { stage_id: STAGE_1, title: "x" })).status).toBe(401);
    // A project that doesn't exist.
    expect((await t.owner.get("/api/studio/projects/pro_nope/board")).status).toBe(404);
  });
});
