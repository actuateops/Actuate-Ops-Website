// Studio OS's records in the "support" module: support requests (tickets).
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in SUPPORT_PROTECTED are set only by
// product code, never by a generic write. Numbers run SR-0001, SR-0002...
import type { EntityDef, Option } from "../../../schema.ts";
import { BY_KIND, clientFields, projectLink, stampField, statusField, statuses } from "./kit.ts";
export const TICKET_KINDS: Option[] = [
  { value: "change", label: "A change" },
  { value: "problem", label: "A problem" },
  { value: "question", label: "A question" },
];
export const TICKET_PRIORITIES: Option[] = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];
export const TICKET_STATUSES = statuses(["new", "New", "blue"], ["in_progress", "Working on it", "orange"], ["waiting_client", "Waiting on client", "purple"], ["resolved", "Resolved", "green"], ["closed", "Closed", "dark"]);
const ticket: EntityDef = {
  name: "ticket",
  module: "support",
  label: "Support request",
  plural: "Support requests",
  titleKey: "title",
  sort: "-updated",
  number: { key: "number", prefix: "SR" },
  promote: { parent: "client_id", ref: "project_id" },
  statuses: TICKET_STATUSES,
  fields: [
    { key: "number", label: "Number", type: "text", readOnly: true, list: true, search: true },
    ...clientFields(),
    projectLink(),
    { key: "title", label: "Title", type: "text", required: true, list: true, search: true },
    { key: "kind", label: "Kind", type: "select", options: TICKET_KINDS, default: "question", list: true },
    { key: "priority", label: "Priority", type: "select", options: TICKET_PRIORITIES, default: "normal", list: true },
    { key: "details", label: "Details", type: "textarea", wide: true },
    statusField(TICKET_STATUSES, "new"),
    { key: "opened_by_kind", label: "Opened by", type: "select", options: BY_KIND.filter((o) => o.value !== "system"), readOnly: true },
    { key: "opened_by_id", label: "Opened by", type: "text", hidden: true },
    { key: "opened_by_name", label: "Opened by", type: "text", readOnly: true, list: true },
    stampField("target_reply_at", "Reply due by"),
    stampField("first_reply_at", "First reply at"),
    stampField("resolved_at", "Resolved at"),
    { key: "thread_id", label: "Conversation", type: "ref", ref: "thread", hidden: true },
  ],
};
export const SUPPORT_ENTITIES: EntityDef[] = [ticket];
export const SUPPORT_PROTECTED: Record<string, string[]> = {
  ticket: ["number", "opened_by_kind", "opened_by_id", "opened_by_name", "target_reply_at", "first_reply_at", "resolved_at", "thread_id"],
};
