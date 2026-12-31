// Studio OS's records in the "threads" module: client message threads and their posts.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in THREADS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef, Option } from "../../../schema.ts";
import { BY_KIND, clientFields, listField, projectLink, stampField, statusField, statuses } from "./kit.ts";
export const THREAD_KINDS: Option[] = [
  { value: "client", label: "With the client" },
  { value: "internal", label: "Team only" },
  { value: "item", label: "Updates on an item" },
];
export const THREAD_CHANNELS: Option[] = [
  { value: "portal", label: "Portal" },
  { value: "whatsapp", label: "WhatsApp" },
];
export const THREAD_STATUSES = statuses(["open", "Open", "green"], ["closed", "Closed", "dark"]);
const thread: EntityDef = {
  name: "thread",
  module: "threads",
  label: "Thread",
  plural: "Threads",
  titleKey: "subject",
  // Newest activity first: last_at fills the start column.
  sort: "-start",
  promote: { parent: "client_id", ref: "project_id", start: "last_at" },
  statuses: THREAD_STATUSES,
  fields: [
    ...clientFields(),
    projectLink(),
    { key: "item_id", label: "Board item", type: "ref", ref: "item" },
    { key: "ticket_id", label: "Support request", type: "ref", ref: "ticket" },
    { key: "subject", label: "Subject", type: "text", required: true, list: true, search: true },
    { key: "kind", label: "Kind", type: "select", options: THREAD_KINDS, default: "client", list: true },
    { key: "channel", label: "Channel", type: "select", options: THREAD_CHANNELS, default: "portal" },
    statusField(THREAD_STATUSES, "open"),
    stampField("last_at", "Last message at"),
    { key: "last_text", label: "Last message", type: "text", max: 300, readOnly: true },
    { key: "team_unread", label: "Unread by the team", type: "number", min: 0, readOnly: true, default: 0 },
    // { "u:<userId>": iso, "c:<contactId>": iso }
    { key: "reads", label: "Seen by", type: "json", hidden: true, default: {} },
  ],
};
const post: EntityDef = {
  name: "post",
  module: "threads",
  label: "Post",
  plural: "Posts",
  titleKey: "body",
  promote: { parent: "thread_id" },
  fields: [
    { key: "thread_id", label: "Thread", type: "ref", ref: "thread", required: true },
    { key: "body", label: "Message", type: "textarea", wide: true },
    { key: "author_kind", label: "From", type: "select", options: BY_KIND, default: "team", readOnly: true },
    { key: "author_id", label: "Author", type: "text", hidden: true },
    { key: "author_name", label: "Written by", type: "text", readOnly: true },
    { key: "internal", label: "Team-only note", type: "boolean", readOnly: true },
    listField("files", "Files"),
    listField("mentions", "Mentions"),
  ],
};
export const THREADS_ENTITIES: EntityDef[] = [thread, post];
export const THREADS_PROTECTED: Record<string, string[]> = {
  thread: ["last_at", "last_text", "team_unread", "reads"],
  post: ["author_kind", "author_id", "author_name", "internal", "files", "mentions"],
};
