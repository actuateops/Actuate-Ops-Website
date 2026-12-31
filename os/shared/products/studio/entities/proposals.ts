// Studio OS's records in the "proposals" module: proposals.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in PROPOSALS_PROTECTED are set only by
// product code, never by a generic write. Numbers run PR-0001, PR-0002...
// Event OS also has a "proposal": always read this one with
// entityOf("studio", "proposal") or the database's bound product.
import type { EntityDef } from "../../../schema.ts";
import { clientFields, listField, statusField, statuses } from "./kit.ts";
export const PROPOSAL_STATUSES = statuses(["draft", "Draft", "grey"], ["sent", "Sent", "blue"], ["accepted", "Accepted", "green"], ["declined", "Declined", "red"], ["expired", "Expired", "dark"]);
const proposal: EntityDef = {
  name: "proposal",
  module: "proposals",
  label: "Proposal",
  plural: "Proposals",
  titleKey: "title",
  sort: "-updated",
  number: { key: "number", prefix: "PR" },
  promote: { parent: "client_id", day: "valid_until" },
  statuses: PROPOSAL_STATUSES,
  fields: [
    { key: "number", label: "Number", type: "text", readOnly: true, list: true, search: true },
    ...clientFields(),
    { key: "title", label: "Title", type: "text", required: true, list: true, search: true },
    { key: "intro", label: "Introduction", type: "textarea", wide: true },
    // [{ name, service, billing, playbook, lines: [{ desc, qty, price }] }], prices in paise
    listField("phases", "Phases"),
    { key: "valid_until", label: "Valid until", type: "date", list: true },
    statusField(PROPOSAL_STATUSES, "draft"),
    // { contact_id, name, at }
    { key: "accepted", label: "Accepted by", type: "json", hidden: true },
  ],
};
export const PROPOSALS_ENTITIES: EntityDef[] = [proposal];
export const PROPOSALS_PROTECTED: Record<string, string[]> = {
  proposal: ["number", "accepted"],
};
