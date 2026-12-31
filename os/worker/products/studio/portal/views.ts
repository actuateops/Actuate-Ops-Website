// What the portal shows of Studio OS's base records, field by field. Every
// portal answer is built from views like these (allow-lists), never by
// passing a record's data on: internal notes, fees, portal keys, internal
// items and hidden stages can't reach a client because nothing here names
// them. Features add views of their own records in their own folders.
import { formatDate } from "../../../../shared/dates.ts";
import { optionLabel, type Rec } from "../../../../shared/schema.ts";
import { statusColour } from "../../../../shared/products/studio/entities/index.ts";
import { ITEM_STATUSES, PROJECT_STATUSES } from "../../../../shared/products/studio/entities/projects.ts";
import { SERVICES, type GroupColour, type StatusColour } from "../../../../shared/products/studio/vocab.ts";
import { firstName } from "../../../settings.ts";
import type { Client, Contact, Item, Project, Stage } from "../core.ts";
import type { HomeUpdate, NeedsYouItem } from "../kit.ts";
/** Words the portal uses for a status, where the team's words would read oddly to the client. */
const CLIENT_WORDS: Record<string, string> = { waiting_client: "Waiting on you", waiting: "Waiting on you" };
const statusOf = (entity: "item" | "project", value: string) => ({
  status: value,
  status_label: CLIENT_WORDS[value] ?? optionLabel(entity === "item" ? ITEM_STATUSES : PROJECT_STATUSES, value),
  status_colour: statusColour(entity, value) as StatusColour,
});
const dayOf = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null);
const dateText = (d: string | null | undefined) => (d ? formatDate(d) : "");
export interface ContactView {
  id: string;
  name: string;
  first_name: string;
  title: string;
  can_approve: boolean;
}
export const contactView = (c: Rec<Contact>): ContactView => ({ id: c.id, name: c.data.name, first_name: firstName(c.data.name), title: c.data.title ?? "", can_approve: c.data.can_approve === true });
/** The other people at their company: names and job titles only. */
export const personView = (c: Rec<Contact>) => ({ id: c.id, name: c.data.name, title: c.data.title ?? "" });
export const clientView = (c: Rec<Client>) => ({ id: c.id, name: c.data.name, welcome: c.data.portal_welcome ?? "" });
export interface ItemView {
  id: string;
  title: string;
  status: string;
  status_label: string;
  status_colour: StatusColour;
  description: string;
  start: string | null;
  due: string | null;
  due_label: string;
  done: boolean;
  done_on: string | null;
  owner: string | null;
  waiting_on_you: boolean;
}
export const itemView = (i: Rec<Item>, names: Map<string, string>): ItemView => ({
  id: i.id,
  title: i.data.title,
  ...statusOf("item", i.data.status),
  description: i.data.description ?? "",
  start: i.data.start || null,
  due: i.data.due || null,
  due_label: dateText(i.data.due),
  done: i.data.status === "done",
  done_on: i.data.status === "done" ? dayOf(i.data.done_at) : null,
  owner: (i.data.owner && names.get(i.data.owner)) || null,
  waiting_on_you: i.data.status === "waiting_client",
});
export interface StageView {
  id: string;
  name: string;
  colour: GroupColour;
  items: ItemView[];
}
export const stageView = (s: Rec<Stage>, items: ItemView[]): StageView => ({ id: s.id, name: s.data.name, colour: s.data.colour ?? "blue", items });
/** A project with what the client may see of its board: visible stages, and only items shown to the client. */
export interface Board {
  project: Rec<Project>;
  stages: Rec<Stage>[];
  /** Shown to the client, on a visible stage. */
  shared: Rec<Item>[];
  /** Every item (for the current stage only: its name is visible, its internal items are not). */
  all: Rec<Item>[];
}
export interface ProjectCard {
  id: string;
  name: string;
  service: string;
  service_label: string;
  status: string;
  status_label: string;
  status_colour: StatusColour;
  progress: number;
  start: string | null;
  due: string | null;
  due_label: string;
  /** The first visible stage with work still to do. */
  stage: { name: string; colour: GroupColour } | null;
  /** The next shared step that isn't done, soonest first. */
  next: { title: string; due: string | null; due_label: string } | null;
  shared: number;
  done: number;
  waiting_on_you: number;
}
const bySoonest = (a: Rec<Item>, b: Rec<Item>) => (a.data.due || "9999").localeCompare(b.data.due || "9999") || (a.data.order ?? 0) - (b.data.order ?? 0);
export function projectCard(b: Board): ProjectCard {
  const p = b.project;
  const open = (i: Rec<Item>) => i.data.status !== "done";
  const current = b.stages.find((s) => b.all.some((i) => i.data.stage_id === s.id && open(i)));
  const next = b.shared.filter(open).sort(bySoonest)[0];
  return {
    id: p.id,
    name: p.data.name,
    service: p.data.service,
    service_label: SERVICES.find((s) => s.value === p.data.service)?.label ?? "Other",
    ...statusOf("project", p.data.status),
    progress: Math.max(0, Math.min(100, Math.round(p.data.progress ?? 0))),
    start: p.data.start || null,
    due: p.data.due || null,
    due_label: dateText(p.data.due),
    stage: current ? { name: current.data.name, colour: current.data.colour ?? "blue" } : null,
    next: next ? { title: next.data.title, due: next.data.due || null, due_label: dateText(next.data.due) } : null,
    shared: b.shared.length,
    done: b.shared.filter((i) => !open(i)).length,
    waiting_on_you: b.shared.filter((i) => i.data.status === "waiting_client").length,
  };
}
export function projectDetail(b: Board, names: Map<string, string>) {
  return {
    ...projectCard(b),
    summary: b.project.data.summary ?? "",
    lead: (b.project.data.lead && names.get(b.project.data.lead)) || null,
    billing_label: b.project.data.billing === "monthly" ? "Monthly" : "One-off project",
    stages: b.stages.map((s) => stageView(s, b.shared.filter((i) => i.data.stage_id === s.id).map((i) => itemView(i, names)))),
  };
}
/** A "Needs you" item as the portal passes it on (only these fields, whatever a feature built). */
export const needView = (n: NeedsYouItem) => ({
  id: String(n.id),
  kind: String(n.kind),
  title: String(n.title),
  detail: n.detail ? String(n.detail) : "",
  project: n.project ? String(n.project) : "",
  due: n.due || null,
  due_label: dateText(n.due),
  action: { label: String(n.action.label), to: String(n.action.to) },
});
export const updateView = (u: HomeUpdate) => ({ id: String(u.id), at: String(u.at), title: String(u.title), text: u.text ? String(u.text) : "", project: u.project ? String(u.project) : "", to: u.to ? String(u.to) : "" });
/** The board's own "Needs you": shared steps waiting on the client. */
export function boardNeeds(boards: Board[]): NeedsYouItem[] {
  return boards.flatMap((b) =>
    b.shared
      .filter((i) => i.data.status === "waiting_client")
      .map((i) => ({
        id: `item:${i.id}`,
        kind: "Waiting on you",
        title: i.data.title,
        detail: i.data.description || "We need something from you before we can carry on with this step.",
        project: b.project.data.name,
        due: i.data.due || null,
        action: { label: "See what we need", to: `/p/studio/projects/${b.project.id}#${i.id}` },
      })),
  );
}
/** The board's own updates: shared steps finished in the last 30 days. */
export function boardUpdates(boards: Board[], since: string): HomeUpdate[] {
  return boards.flatMap((b) =>
    b.shared
      .filter((i) => i.data.status === "done" && i.data.done_at && i.data.done_at >= since)
      .map((i) => ({ id: `done:${i.id}`, at: i.data.done_at, title: `Done: ${i.data.title}`, project: b.project.data.name, to: `/p/studio/projects/${b.project.id}#${i.id}` })),
  );
}
