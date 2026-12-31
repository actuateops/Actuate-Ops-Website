// Studio OS's records in the "time" module: time logs.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in TIME_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
export const TIME_ENTITIES: EntityDef[] = [];
export const TIME_PROTECTED: Record<string, string[]> = {};
