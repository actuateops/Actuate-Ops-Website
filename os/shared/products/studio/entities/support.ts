// Studio OS's records in the "support" module: support requests (tickets).
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in SUPPORT_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
export const SUPPORT_ENTITIES: EntityDef[] = [];
export const SUPPORT_PROTECTED: Record<string, string[]> = {};
