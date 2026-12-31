// Studio OS's records in the "reporting" module: monthly reports.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in REPORTS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
import { internalNote, listField, projectFields, stampField, statusField, statuses } from "./kit.ts";
export const REPORT_STATUSES = statuses(["draft", "Draft", "grey"], ["published", "Published", "green"]);
const report: EntityDef = {
  name: "report",
  module: "reporting",
  label: "Monthly report",
  plural: "Monthly reports",
  titleKey: "title",
  sort: "-updated",
  promote: { parent: "project_id" },
  statuses: REPORT_STATUSES,
  fields: [
    ...projectFields(),
    { key: "month", label: "Month", type: "text", required: true, max: 7, list: true, placeholder: "YYYY-MM" },
    { key: "title", label: "Title", type: "text", required: true, list: true, search: true },
    { key: "done", label: "What we did", type: "textarea", wide: true },
    {
      key: "numbers",
      label: "The numbers",
      type: "items",
      wide: true,
      hint: "Entered by hand from the client's own tools.",
      columns: [
        { key: "label", label: "What", type: "text", required: true, max: 80 },
        { key: "value", label: "Number", type: "text", required: true, max: 40 },
        { key: "note", label: "Note", type: "text", max: 200 },
      ],
    },
    { key: "next", label: "Next month", type: "textarea", wide: true },
    listField("files", "Files"),
    statusField(REPORT_STATUSES, "draft"),
    stampField("published_at", "Published at"),
    // [{ contact_id, name, at, comment }]
    listField("acks", "Read by"),
    internalNote(),
  ],
};
export const REPORTS_ENTITIES: EntityDef[] = [report];
export const REPORTS_PROTECTED: Record<string, string[]> = {
  report: ["files", "published_at", "acks"],
};
