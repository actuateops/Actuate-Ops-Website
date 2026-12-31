// Studio OS's records in the "meetings" module: meetings, decisions and action items.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in MEETINGS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
import { clientFields, internalNote, listField, projectLink } from "./kit.ts";
const meeting: EntityDef = {
  name: "meeting",
  module: "meetings",
  label: "Meeting",
  plural: "Meetings",
  titleKey: "title",
  sort: "-day",
  promote: { parent: "client_id", ref: "project_id", day: "at", start: "at" },
  fields: [
    ...clientFields(),
    projectLink(),
    { key: "title", label: "Title", type: "text", required: true, list: true, search: true },
    { key: "at", label: "When", type: "datetime", required: true, list: true },
    { key: "attendees", label: "Who was there", type: "text", max: 500 },
    { key: "notes", label: "Notes", type: "textarea", max: 20_000, wide: true },
    // [text]
    { key: "decisions", label: "Decisions", type: "json", hidden: true, default: [] },
    {
      key: "actions",
      label: "Action items",
      type: "items",
      wide: true,
      columns: [
        { key: "text", label: "Action", type: "text", required: true, max: 300 },
        { key: "owner", label: "Who", type: "user" },
        { key: "due", label: "By", type: "date" },
        { key: "item_id", label: "Board item", type: "ref", ref: "item" },
      ],
    },
    { key: "shared", label: "Shared with the client", type: "boolean", list: true },
    // [{ contact_id, name, at }]
    listField("confirmations", "Confirmed by"),
    internalNote(),
  ],
};
export const MEETINGS_ENTITIES: EntityDef[] = [meeting];
export const MEETINGS_PROTECTED: Record<string, string[]> = {
  meeting: ["confirmations"],
};
