// Studio OS's records in the "proposals" module: proposals.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in PROPOSALS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
export const PROPOSALS_ENTITIES: EntityDef[] = [];
export const PROPOSALS_PROTECTED: Record<string, string[]> = {};
