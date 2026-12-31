// Studio OS's records in the "projects" module: projects, their stages and items.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in PROJECTS_PROTECTED are set only by
// product code, never by a generic write. A project's fee needs Billing
// as well (`module: "billing"`), so team members never see it.
import type { EntityDef } from "../../../schema.ts";
import { PRIORITIES, SERVICES } from "../vocab.ts";
import { BILLING_OPTIONS, clientFields, GROUP_COLOUR_OPTIONS, internalNote, options, projectFields, stampField, statusField, statuses } from "./kit.ts";
export const PROJECT_STATUSES = statuses(
  ["planning", "Planning", "grey"],
  ["active", "Active", "blue"],
  ["waiting", "Waiting on client", "purple"],
  ["on_hold", "On hold", "orange"],
  ["done", "Done", "green"],
  ["cancelled", "Cancelled", "dark"],
);
const project: EntityDef = {
  name: "project",
  module: "projects",
  label: "Project",
  plural: "Projects",
  titleKey: "name",
  sort: "title",
  // Never promote the fee to `amount`: that column is returned to every role.
  promote: { parent: "client_id", ref: "lead", day: "due", start: "start", end: "due" },
  statuses: PROJECT_STATUSES,
  fields: [
    ...clientFields(),
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "service", label: "Service", type: "select", options: options(SERVICES), required: true, list: true },
    { key: "billing", label: "Billing", type: "select", options: BILLING_OPTIONS, default: "one_time" },
    statusField(PROJECT_STATUSES, "planning"),
    { key: "start", label: "Start", type: "date" },
    { key: "due", label: "Due", type: "date", list: true },
    { key: "fee", label: "Fee", type: "money", module: "billing", hint: "For a monthly retainer, the fee each month. Only roles with Billing see it." },
    { key: "lead", label: "Project lead", type: "user", list: true },
    { key: "summary", label: "Summary", type: "textarea", wide: true, hint: "The client sees this in their portal." },
    internalNote(),
    { key: "progress", label: "Progress", type: "percent", readOnly: true, default: 0, list: true },
    { key: "playbook", label: "Made from playbook", type: "text", hidden: true },
    { key: "last_invoiced", label: "Last invoiced (month)", type: "text", max: 7, hidden: true },
  ],
};
const stage: EntityDef = {
  name: "stage",
  module: "projects",
  label: "Stage",
  plural: "Stages",
  titleKey: "name",
  promote: { parent: "project_id" },
  fields: [
    { key: "project_id", label: "Project", type: "ref", ref: "project", required: true },
    { key: "name", label: "Name", type: "text", required: true, max: 80, list: true },
    { key: "colour", label: "Colour", type: "select", options: GROUP_COLOUR_OPTIONS, default: "blue", list: true },
    { key: "order", label: "Order", type: "number", default: 0, min: 0, max: 10_000 },
    { key: "client_visible", label: "The client sees this stage", type: "boolean", default: true },
  ],
};
export const ITEM_STATUSES = statuses(
  ["not_started", "Not started", "grey"],
  ["working", "Working on it", "orange"],
  ["stuck", "Stuck", "red"],
  ["waiting_client", "Waiting on client", "purple"],
  ["review", "In review", "blue"],
  ["done", "Done", "green"],
);
const item: EntityDef = {
  name: "item",
  module: "projects",
  label: "Item",
  plural: "Items",
  titleKey: "title",
  sort: "day",
  promote: { parent: "project_id", ref: "stage_id", day: "due", start: "start", end: "due" },
  statuses: ITEM_STATUSES,
  fields: [
    ...projectFields(),
    { key: "stage_id", label: "Stage", type: "ref", ref: "stage", required: true },
    { key: "title", label: "Title", type: "text", required: true, list: true, search: true },
    statusField(ITEM_STATUSES, "not_started"),
    { key: "priority", label: "Priority", type: "select", options: options(PRIORITIES), default: "medium", list: true },
    { key: "owner", label: "Owner", type: "user", list: true },
    { key: "start", label: "Start", type: "date" },
    { key: "due", label: "Due", type: "date", list: true },
    { key: "show_client", label: "Show to the client", type: "boolean", default: false, list: true },
    { key: "description", label: "Description", type: "textarea", wide: true, hint: "The client sees this when the item is shown to them." },
    internalNote(),
    { key: "order", label: "Order", type: "number", default: 0, min: 0, max: 100_000 },
    stampField("done_at", "Done at"),
  ],
};
export const PROJECTS_ENTITIES: EntityDef[] = [project, stage, item];
export const PROJECTS_PROTECTED: Record<string, string[]> = {
  project: ["progress", "playbook", "last_invoiced"],
  item: ["done_at"],
};
