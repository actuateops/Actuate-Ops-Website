// Studio OS's records in the "approvals" module: deliverables and requests.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in APPROVALS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
export const APPROVALS_ENTITIES: EntityDef[] = [];
export const APPROVALS_PROTECTED: Record<string, string[]> = {};
