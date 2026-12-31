// Studio OS's own kinds of record, joined from one file per area, with the
// fields only product code may set. Invoices and payments are shared
// (shared/entities/common.ts) and only named in the pack's `entities`.
//
// Two names are also another product's: "client" (CA OS) and "proposal"
// (Event OS). Studio OS's own definitions win on its installs (entityOf),
// but shared lookups made without a product get the other product's, so
// Studio code always goes through entityOf("studio", ...) or the database's
// bound product (docs/studio/build-log.md, task 2's name check).
import type { EntityDef } from "../../../schema.ts";
import type { StatusColour } from "../vocab.ts";
import type { StudioStatus } from "./kit.ts";
import { CLIENTS_ENTITIES, CLIENTS_PROTECTED } from "./clients.ts";
import { PROJECTS_ENTITIES, PROJECTS_PROTECTED } from "./projects.ts";
import { THREADS_ENTITIES, THREADS_PROTECTED } from "./threads.ts";
import { FILES_ENTITIES, FILES_PROTECTED } from "./files.ts";
import { APPROVALS_ENTITIES, APPROVALS_PROTECTED } from "./approvals.ts";
import { ACCESS_ENTITIES, ACCESS_PROTECTED } from "./access.ts";
import { REPORTS_ENTITIES, REPORTS_PROTECTED } from "./reports.ts";
import { SUPPORT_ENTITIES, SUPPORT_PROTECTED } from "./support.ts";
import { MEETINGS_ENTITIES, MEETINGS_PROTECTED } from "./meetings.ts";
import { PROPOSALS_ENTITIES, PROPOSALS_PROTECTED } from "./proposals.ts";
import { TIME_ENTITIES, TIME_PROTECTED } from "./time.ts";
import { SETTINGS_ENTITIES, SETTINGS_PROTECTED } from "./settings.ts";
export const STUDIO_ENTITIES: EntityDef[] = [
  ...CLIENTS_ENTITIES,
  ...PROJECTS_ENTITIES,
  ...THREADS_ENTITIES,
  ...FILES_ENTITIES,
  ...APPROVALS_ENTITIES,
  ...ACCESS_ENTITIES,
  ...REPORTS_ENTITIES,
  ...SUPPORT_ENTITIES,
  ...MEETINGS_ENTITIES,
  ...PROPOSALS_ENTITIES,
  ...TIME_ENTITIES,
  ...SETTINGS_ENTITIES,
];
export const STUDIO_PROTECTED: Record<string, string[]> = {
  ...CLIENTS_PROTECTED,
  ...PROJECTS_PROTECTED,
  ...THREADS_PROTECTED,
  ...FILES_PROTECTED,
  ...APPROVALS_PROTECTED,
  ...ACCESS_PROTECTED,
  ...REPORTS_PROTECTED,
  ...SUPPORT_PROTECTED,
  ...MEETINGS_PROTECTED,
  ...PROPOSALS_PROTECTED,
  ...TIME_PROTECTED,
  ...SETTINGS_PROTECTED,
};
/**
 * The colour name (vocab.ts) of every status, by record kind and value:
 * STATUS_COLOURS.item.stuck is "red". A deliverable's is its approval
 * `state`. Statuses also keep a platform tone, so the shared screens still
 * work; Studio's own screens fill cells from this map. (vocab.ts's
 * STATUS_COLOURS is the list of names; import one of them under another
 * name where both are needed.)
 */
export const STATUS_COLOURS: Record<string, Record<string, StatusColour>> = {};
for (const e of STUDIO_ENTITIES) {
  const list = (e.statuses ?? e.fields.find((f) => f.key === "state")?.options) as Partial<StudioStatus>[] | undefined;
  if (list?.length) STATUS_COLOURS[e.name] = Object.fromEntries(list.map((s) => [s.value!, s.colour ?? "grey"]));
}
/** One status's colour name: grey for anything unknown. */
export const statusColour = (entity: string, value: string | null | undefined): StatusColour => STATUS_COLOURS[entity]?.[value ?? ""] ?? "grey";
