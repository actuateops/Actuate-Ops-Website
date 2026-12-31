// Studio OS's records in the "settings" module: saved service playbooks.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in SETTINGS_PROTECTED are set only by
// product code, never by a generic write. A saved playbook replaces the
// built-in one for its service (playbooks.ts, task 8a); only admins change
// records in the settings module.
import type { EntityDef } from "../../../schema.ts";
import { SERVICES } from "../vocab.ts";
import { BILLING_OPTIONS, listField, options } from "./kit.ts";
const playbook: EntityDef = {
  name: "playbook",
  module: "settings",
  label: "Playbook",
  plural: "Playbooks",
  titleKey: "name",
  sort: "title",
  fields: [
    { key: "service", label: "Service", type: "select", options: options(SERVICES), required: true, list: true },
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "about", label: "About", type: "textarea", wide: true },
    { key: "billing", label: "Billing", type: "select", options: BILLING_OPTIONS, default: "one_time" },
    // In the shape of playbooks.ts.
    listField("stages", "Stages"),
    listField("deliverables", "Deliverables"),
    listField("requests", "Requests"),
    listField("access", "Access needed"),
  ],
};
export const SETTINGS_ENTITIES: EntityDef[] = [playbook];
export const SETTINGS_PROTECTED: Record<string, string[]> = {};
