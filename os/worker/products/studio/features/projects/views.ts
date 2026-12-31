// What the team's boards send to the app: the team's names, and plain
// views of projects, stages and items. Fees are left out for roles without
// Billing (the same rule as the generic records API's redaction), and the
// views never carry a contact's portal key (contacts are in
// ../clients/views.ts). The Clients feature uses these too.
import type { Rec } from "../../../../../shared/schema.ts";
import { can, type Ctx } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import type { Item, Project, Stage } from "../../core.ts";
/** A person on the team, for owner, lead and manager pickers. */
export interface Person {
  id: string;
  name: string;
}
/** Everyone on the team who can be given work (not people who were switched off). */
export async function teamPeople(env: Env): Promise<Person[]> {
  const rows = await env.DB.prepare("SELECT id, name FROM users WHERE status != 'disabled' ORDER BY name COLLATE NOCASE").all<Person>();
  return rows.results.map((r) => ({ id: r.id, name: r.name }));
}
export type ProjectView = Omit<Project, "fee"> & { id: string; fee?: number | null; updated_at: string };
export type StageView = Stage & { id: string };
export type ItemView = Item & { id: string; updated_at: string };
/** A project, with its fee only for roles with Billing. */
export function projectView(c: Ctx, r: Rec<Project>): ProjectView {
  const { fee, ...rest } = r.data;
  return { ...rest, id: r.id, updated_at: r.updated_at, ...(can(c, "billing") ? { fee: fee ?? null } : {}) };
}
export const stageView = (r: Rec<Stage>): StageView => ({ ...r.data, id: r.id, client_visible: r.data.client_visible !== false });
export const itemView = (r: Rec<Item>): ItemView => ({ ...r.data, id: r.id, show_client: r.data.show_client === true, updated_at: r.updated_at });
/** What the signed-in person may do on boards. */
export function rightsOf(c: Ctx) {
  return {
    /** Change projects, stages and items. */
    edit: can(c, "projects", "edit"),
    /** Change clients and their contacts. */
    clients: can(c, "clients", "edit"),
    /** See fees. */
    billing: can(c, "billing"),
  };
}
export type Rights = ReturnType<typeof rightsOf>;
/** The stage the work is in: the first (in board order) with work not done, else the last. */
export function currentStage(stages: StageView[], items: { stage_id: string; status: string }[]): StageView | null {
  for (const s of stages) if (items.some((i) => i.stage_id === s.id && i.status !== "done")) return s;
  return stages.at(-1) ?? null;
}
/** The earliest due date of work not done yet (it may be past). */
export function nextDue(items: { status: string; due: string }[]): string {
  return items.filter((i) => i.status !== "done" && i.due).map((i) => i.due).sort()[0] ?? "";
}
