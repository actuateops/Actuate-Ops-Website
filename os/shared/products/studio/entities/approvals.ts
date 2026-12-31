// Studio OS's records in the "approvals" module: deliverables (with their versions) and requests to clients.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in APPROVALS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef, Option } from "../../../schema.ts";
import { internalNote, listField, projectFields, stampField, statusField, statuses } from "./kit.ts";
export const DELIVERABLE_KINDS: Option[] = [
  { value: "design", label: "Design" },
  { value: "copy", label: "Copy" },
  { value: "document", label: "Document" },
  { value: "video", label: "Video" },
  { value: "other", label: "Other" },
];
/** A deliverable's approval state (its `state` field: only Studio OS moves it). */
export const DELIVERABLE_STATES = statuses(["draft", "Draft", "grey"], ["waiting", "Waiting for approval", "purple"], ["changes", "Changes asked", "red"], ["approved", "Approved", "green"]);
const deliverable: EntityDef = {
  name: "deliverable",
  module: "approvals",
  label: "Deliverable",
  plural: "Deliverables",
  titleKey: "title",
  sort: "-updated",
  promote: { parent: "project_id", ref: "item_id" },
  fields: [
    ...projectFields(),
    { key: "item_id", label: "Board item", type: "ref", ref: "item" },
    { key: "title", label: "Title", type: "text", required: true, list: true, search: true },
    { key: "kind", label: "Kind", type: "select", options: DELIVERABLE_KINDS, default: "design", list: true },
    { key: "description", label: "Description", type: "textarea", wide: true, hint: "The client sees this with each version." },
    { key: "state", label: "Approval", type: "select", options: DELIVERABLE_STATES, default: "draft", readOnly: true, list: true },
    // [{ n, files: [fileId], note, sent_at, sent_by, sent_to: [contactId] }]
    listField("versions", "Versions"),
    // [{ version, decision, contact_id, name, note, at }]
    listField("decisions", "Decisions"),
    stampField("approved_at", "Approved at"),
    { key: "approved_name", label: "Approved by (typed name)", type: "text", readOnly: true },
    internalNote(),
  ],
};
export const REQUEST_STATUSES = statuses(["open", "Waiting on client", "purple"], ["answered", "Answered", "blue"], ["done", "Done", "green"]);
/** Something the agency needs from the client ("Needs from you" in the portal). */
const request: EntityDef = {
  name: "request",
  module: "approvals",
  label: "Request",
  plural: "Requests",
  titleKey: "title",
  sort: "day",
  promote: { parent: "project_id", day: "due" },
  statuses: REQUEST_STATUSES,
  fields: [
    ...projectFields(),
    { key: "title", label: "What we need", type: "text", required: true, list: true, search: true },
    { key: "details", label: "Details", type: "textarea", wide: true, hint: "What exactly, and why it's needed." },
    { key: "due", label: "Needed by", type: "date", list: true },
    statusField(REQUEST_STATUSES, "open"),
    { key: "answer", label: "Their answer", type: "textarea", readOnly: true },
    { key: "answered_by", label: "Answered by", type: "text", readOnly: true },
    stampField("answered_at", "Answered at"),
    listField("files", "Files"),
    internalNote(),
  ],
};
export const APPROVALS_ENTITIES: EntityDef[] = [deliverable, request];
export const APPROVALS_PROTECTED: Record<string, string[]> = {
  deliverable: ["state", "versions", "decisions", "approved_at", "approved_name"],
  request: ["answer", "answered_by", "answered_at", "files"],
};
