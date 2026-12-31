// Studio OS's records in the "time" module: time logs.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in TIME_PROTECTED are set only by
// product code, never by a generic write. Cost rates and margins are
// money: they live in settings and need Billing (task 24), never here.
import type { EntityDef } from "../../../schema.ts";
import { projectFields } from "./kit.ts";
const timelog: EntityDef = {
  name: "timelog",
  module: "time",
  label: "Time entry",
  plural: "Time",
  titleKey: "note",
  sort: "-day",
  promote: { parent: "project_id", ref: "user", day: "date" },
  fields: [
    ...projectFields(),
    { key: "item_id", label: "Board item", type: "ref", ref: "item" },
    { key: "user", label: "Who", type: "user", required: true, list: true },
    { key: "date", label: "Date", type: "date", required: true, list: true },
    { key: "minutes", label: "Minutes", type: "number", required: true, min: 1, max: 1440, list: true },
    { key: "note", label: "What", type: "text", list: true },
    { key: "billable", label: "Billable", type: "boolean", default: true, list: true },
  ],
};
export const TIME_ENTITIES: EntityDef[] = [timelog];
export const TIME_PROTECTED: Record<string, string[]> = {};
