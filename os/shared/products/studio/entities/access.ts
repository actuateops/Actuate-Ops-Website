// Studio OS's records in the "access" module: the access checklist.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in ACCESS_PROTECTED are set only by
// product code, never by a generic write. There are no password fields,
// ever: the steps ask the client to add a user or give read-only access.
import type { EntityDef } from "../../../schema.ts";
import { ACCESS_SYSTEMS } from "../vocab.ts";
import { clientFields, internalNote, options, projectLink, stampField, statusField, statuses } from "./kit.ts";
export const ACCESS_STATUSES = statuses(["needed", "Needed", "grey"], ["asked", "Asked", "orange"], ["given", "Given", "blue"], ["checked", "Checked", "green"], ["not_needed", "Not needed", "dark"]);
const access: EntityDef = {
  name: "access",
  module: "access",
  label: "Access item",
  plural: "Access checklist",
  titleKey: "what",
  sort: "-updated",
  promote: { parent: "client_id", ref: "project_id" },
  statuses: ACCESS_STATUSES,
  fields: [
    ...clientFields(),
    projectLink(),
    { key: "system", label: "System", type: "select", options: options(ACCESS_SYSTEMS), required: true, list: true },
    { key: "what", label: "What we need", type: "text", required: true, list: true, search: true, placeholder: "e.g. Add us as a user with the Manager role" },
    { key: "how", label: "How to give it", type: "textarea", max: 4000, wide: true, hint: "Plain steps the client follows. Never ask for a password." },
    statusField(ACCESS_STATUSES, "needed"),
    stampField("given_at", "Given at"),
    { key: "given_note", label: "Their note", type: "textarea", readOnly: true },
    { key: "checked_by", label: "Checked by", type: "user", readOnly: true },
    internalNote(),
  ],
};
export const ACCESS_ENTITIES: EntityDef[] = [access];
export const ACCESS_PROTECTED: Record<string, string[]> = {
  access: ["given_at", "given_note", "checked_by"],
};
