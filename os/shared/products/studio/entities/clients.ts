// Studio OS's records in the "clients" module: clients, contacts and the notification log.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in CLIENTS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef, Option } from "../../../schema.ts";
import { clientFields, GROUP_COLOUR_OPTIONS, stampField, statusField, statuses } from "./kit.ts";
export const CLIENT_STATUSES = statuses(["lead", "Lead", "grey"], ["onboarding", "Onboarding", "blue"], ["active", "Active", "green"], ["paused", "Paused", "orange"], ["left", "Left", "dark"]);
const client: EntityDef = {
  name: "client",
  module: "clients",
  label: "Client",
  plural: "Clients",
  titleKey: "name",
  sort: "title",
  promote: { ref: "manager" },
  statuses: CLIENT_STATUSES,
  fields: [
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    statusField(CLIENT_STATUSES, "onboarding"),
    { key: "industry", label: "Industry", type: "text", list: true, placeholder: "e.g. Restaurant group" },
    { key: "city", label: "City", type: "text", list: true },
    { key: "website", label: "Website", type: "text", max: 300, placeholder: "https://" },
    { key: "manager", label: "Account manager", type: "user", list: true },
    { key: "colour", label: "Colour", type: "select", options: GROUP_COLOUR_OPTIONS, default: "blue", hint: "The colour of the client's badge on boards." },
    { key: "email", label: "Email for bills", type: "email", search: true },
    { key: "phone", label: "Phone for bills", type: "phone", search: true },
    { key: "gstin", label: "GSTIN", type: "text", max: 15, search: true, more: true },
    { key: "address", label: "Address for bills", type: "textarea", max: 500, more: true },
    { key: "portal_welcome", label: "Welcome message in the portal", type: "textarea", max: 1000, more: true, wide: true, hint: "The client sees this at the top of their portal." },
    { key: "notes", label: "Internal notes", type: "textarea", more: true, wide: true, hint: "Only your team sees these." },
  ],
};
export const CONTACT_STATUSES = statuses(["active", "Active", "green"], ["removed", "Removed", "dark"]);
export const NOTIFY_CHANNELS: Option[] = [
  { value: "email", label: "Email" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "none", label: "No messages" },
];
export const DIGEST_OPTIONS: Option[] = [
  { value: "instant", label: "As it happens" },
  { value: "daily", label: "Once a day, in one message" },
];
const contact: EntityDef = {
  name: "contact",
  module: "clients",
  label: "Contact",
  plural: "Contacts",
  titleKey: "name",
  sort: "title",
  promote: { parent: "client_id" },
  statuses: CONTACT_STATUSES,
  fields: [
    ...clientFields(),
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "title", label: "Job title", type: "text", list: true },
    { key: "email", label: "Email", type: "email", list: true, search: true },
    { key: "phone", label: "Mobile", type: "phone", search: true },
    { key: "can_approve", label: "Can approve work", type: "boolean", list: true },
    { key: "portal", label: "Can use the portal", type: "boolean", list: true, hint: "Only people you invite see the portal. Turning this off stops their links and sign-ins at once." },
    { key: "notify", label: "How we send them updates", type: "select", options: NOTIFY_CHANNELS, default: "email" },
    { key: "digest", label: "How often", type: "select", options: DIGEST_OPTIONS, default: "instant" },
    statusField(CONTACT_STATUSES, "active"),
    { key: "portal_key", label: "Portal key", type: "text", hidden: true },
    stampField("last_seen", "Last in the portal"),
  ],
};
export const NOTIFICATION_KINDS: Option[] = [
  { value: "portal_link", label: "Portal link" },
  { value: "approval_needed", label: "Approval needed" },
  { value: "request", label: "Something we need" },
  { value: "reply", label: "Reply from the team" },
  { value: "report_ready", label: "Monthly report ready" },
  { value: "invoice", label: "Invoice" },
  { value: "ticket_update", label: "Support request update" },
  { value: "meeting_shared", label: "Meeting notes shared" },
  { value: "weekly_update", label: "Weekly update" },
  { value: "proposal", label: "Proposal" },
];
export const NOTIFICATION_STATUSES = statuses(
  ["queued", "Queued", "grey"],
  ["waiting", "Waiting for approval", "purple"],
  ["sent", "Sent", "green"],
  ["simulated", "Simulated", "blue"],
  ["failed", "Failed", "red"],
  ["skipped", "Skipped", "dark"],
);
/** The log of every message to a client's contacts. Only Studio OS writes it (notify.ts). */
const notification: EntityDef = {
  name: "notification",
  module: "clients",
  label: "Notification",
  plural: "Notifications",
  titleKey: "subject",
  sort: "-updated",
  promote: { parent: "client_id", ref: "contact_id" },
  statuses: NOTIFICATION_STATUSES,
  fields: [
    { key: "client_id", label: "Client", type: "ref", ref: "client", required: true, readOnly: true },
    { key: "contact_id", label: "Contact", type: "ref", ref: "contact", readOnly: true },
    { key: "contact_name", label: "To", type: "text", readOnly: true, list: true },
    { key: "channel", label: "Channel", type: "select", options: NOTIFY_CHANNELS.filter((o) => o.value !== "none"), readOnly: true, list: true },
    { key: "kind", label: "About", type: "select", options: NOTIFICATION_KINDS, required: true, readOnly: true, list: true },
    { key: "subject", label: "Subject", type: "text", required: true, readOnly: true, list: true },
    { key: "body", label: "Message", type: "textarea", readOnly: true },
    { key: "link", label: "Link", type: "text", max: 1000, readOnly: true },
    { key: "entity", label: "Record kind", type: "text", hidden: true },
    { key: "entity_id", label: "Record", type: "text", hidden: true },
    statusField(NOTIFICATION_STATUSES, "queued", { readOnly: true }),
    stampField("sent_at", "Sent at"),
    { key: "error", label: "Why it wasn't sent", type: "text", max: 500, readOnly: true },
    { key: "batch", label: "Daily batch", type: "text", hidden: true },
  ],
};
export const CLIENTS_ENTITIES: EntityDef[] = [client, contact, notification];
export const CLIENTS_PROTECTED: Record<string, string[]> = {
  contact: ["portal_key", "last_seen"],
  notification: notification.fields.map((f) => f.key),
};
