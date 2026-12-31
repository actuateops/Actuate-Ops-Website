// Studio OS's records in the "meetings" module: meetings, decisions and action items.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in MEETINGS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
export const MEETINGS_ENTITIES: EntityDef[] = [];
export const MEETINGS_PROTECTED: Record<string, string[]> = {};
