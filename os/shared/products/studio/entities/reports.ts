// Studio OS's records in the "reporting" module: monthly reports.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in REPORTS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
export const REPORTS_ENTITIES: EntityDef[] = [];
export const REPORTS_PROTECTED: Record<string, string[]> = {};
