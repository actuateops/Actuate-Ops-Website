// The shape of a service playbook: the stages, items, deliverables,
// requests and access a new project of one service starts with. The
// built-in playbooks (one file per service in this folder) and the edited
// copies saved in Settings (the "playbook" record) share this shape.
// planFromPlaybook (../playbooks.ts) turns one into the records to create.
import type { AccessSystem, GroupColour, Priority, Service } from "../vocab.ts";

export const BILLINGS = [
  { value: "one_time", label: "One-time" },
  { value: "monthly", label: "Monthly" },
] as const;
export type Billing = (typeof BILLINGS)[number]["value"];

export const DELIVERABLE_KINDS = [
  { value: "design", label: "Design" },
  { value: "copy", label: "Copy" },
  { value: "document", label: "Document" },
  { value: "video", label: "Video" },
  { value: "other", label: "Other" },
] as const;
export type DeliverableKind = (typeof DELIVERABLE_KINDS)[number]["value"];

/** One row on the project board. Offsets are calendar days from the project's start. */
export interface PlaybookItem {
  title: string;
  /** Days after the project's start: 0 is its first day. */
  start: number;
  /** How many days it takes, counting the first: 1 means it's due the day it starts. */
  days: number;
  /** Shown to the client in the portal, with its description. */
  show_client: boolean;
  priority: Priority;
  /** Shared with the client when show_client is on, so write it for them. */
  description?: string;
}

/** One group on the project board. */
export interface PlaybookStage {
  /** Unique within the playbook. */
  name: string;
  colour: GroupColour;
  items: PlaybookItem[];
}

/** Work the client approves, version by version. */
export interface PlaybookDeliverable {
  title: string;
  kind: DeliverableKind;
  /** The name of the stage it belongs to. */
  stage: string;
  /** The title of the item in that stage that produces it; the plan links the two. */
  item?: string;
  description?: string;
}

/** Something we need from the client ("Needs from you"). */
export interface PlaybookRequest {
  title: string;
  details: string;
  /** Due this many days after the project's start. */
  due: number;
}

/** Access the client gives us. Never a password: a user added with a role, or read-only access. */
export interface PlaybookAccess {
  system: AccessSystem;
  /** The exact access we need: "Manager access to your Business Profile for our team email". */
  what: string;
  /** Plain numbered steps for the client, one per line: "1. Open …". */
  how: string;
}

export interface Playbook {
  service: Service;
  name: string;
  /** One or two sentences on what the playbook covers. */
  about: string;
  billing: Billing;
  stages: PlaybookStage[];
  deliverables: PlaybookDeliverable[];
  requests: PlaybookRequest[];
  access: PlaybookAccess[];
}

// ---------- What planFromPlaybook returns ----------
// Field names follow the records in docs/studio/plan.md, section 8. Records
// don't exist yet, so links are indexes: `stage` is the index in `stages`
// (equal to that stage's `order`), and a deliverable's `item` is the index
// in `items`. The caller sets stage_id and item_id once it has created them.

export interface PlannedStage {
  name: string;
  colour: GroupColour;
  order: number;
  client_visible: boolean;
}

export interface PlannedItem {
  /** Index in Plan.stages. */
  stage: number;
  /** Position within its stage, from 0. */
  order: number;
  title: string;
  status: "not_started";
  priority: Priority;
  /** YYYY-MM-DD */
  start: string;
  /** YYYY-MM-DD: the item's last day. */
  due: string;
  show_client: boolean;
  description: string;
}

export interface PlannedDeliverable {
  title: string;
  kind: DeliverableKind;
  description: string;
  state: "draft";
  /** Index in Plan.stages. */
  stage: number;
  /** Index in Plan.items, or null when the playbook names no item. */
  item: number | null;
}

export interface PlannedRequest {
  title: string;
  details: string;
  /** YYYY-MM-DD */
  due: string;
  status: "open";
}

export interface PlannedAccess {
  system: AccessSystem;
  what: string;
  how: string;
  status: "needed";
}

export interface Plan {
  service: Service;
  billing: Billing;
  /** The playbook's name. */
  playbook: string;
  /** YYYY-MM-DD: the project's first day. */
  start: string;
  /** YYYY-MM-DD: the last item's due date. For a monthly playbook, the end of the first month's work, not of the project. */
  end: string;
  stages: PlannedStage[];
  items: PlannedItem[];
  deliverables: PlannedDeliverable[];
  requests: PlannedRequest[];
  access: PlannedAccess[];
}
