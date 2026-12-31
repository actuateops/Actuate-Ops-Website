// Studio OS's records in the "access" module: the access checklist.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in ACCESS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
export const ACCESS_ENTITIES: EntityDef[] = [];
export const ACCESS_PROTECTED: Record<string, string[]> = {};
