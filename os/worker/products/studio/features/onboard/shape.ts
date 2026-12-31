// The records a playbook's plan becomes, field by field (docs/studio/plan.md,
// section 8). Onboarding writes exactly these, and the playbook check runs
// the same data through the records' own rules first (saved.ts), so a
// playbook that passes the check can always be created.
import type { PlannedAccess, PlannedDeliverable, PlannedItem, PlannedRequest, PlannedStage } from "../../../../../shared/products/studio/playbooks.ts";

export const stageData = (projectId: string, s: PlannedStage) => ({
  project_id: projectId,
  name: s.name,
  colour: s.colour,
  order: s.order,
  client_visible: s.client_visible,
});

/** Items start with nobody on them: the team picks owners on the board. */
export const itemData = (projectId: string, projectName: string, stageId: string, it: PlannedItem) => ({
  project_id: projectId,
  project_name: projectName,
  stage_id: stageId,
  title: it.title,
  status: it.status,
  priority: it.priority,
  owner: "",
  start: it.start,
  due: it.due,
  show_client: it.show_client,
  description: it.description,
  internal_note: "",
  order: it.order,
});

export const deliverableData = (projectId: string, projectName: string, itemId: string, d: PlannedDeliverable) => ({
  project_id: projectId,
  project_name: projectName,
  item_id: itemId,
  title: d.title,
  kind: d.kind,
  description: d.description,
  state: d.state,
  versions: [],
  decisions: [],
  approved_at: "",
  approved_name: "",
  internal_note: "",
});

export const requestData = (projectId: string, projectName: string, r: PlannedRequest) => ({
  project_id: projectId,
  project_name: projectName,
  title: r.title,
  details: r.details,
  due: r.due,
  status: r.status,
  answer: "",
  answered_by: "",
  answered_at: "",
  files: [],
  internal_note: "",
});

export const accessData = (clientId: string, clientName: string, projectId: string, a: PlannedAccess) => ({
  client_id: clientId,
  client_name: clientName,
  project_id: projectId,
  system: a.system,
  what: a.what,
  how: a.how,
  status: a.status,
  given_at: "",
  given_note: "",
  checked_by: "",
  internal_note: "",
});
