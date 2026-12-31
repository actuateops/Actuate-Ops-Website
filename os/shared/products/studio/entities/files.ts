// Studio OS's records in the "files" module: the files library (assets).
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in FILES_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
export const FILES_ENTITIES: EntityDef[] = [];
export const FILES_PROTECTED: Record<string, string[]> = {};
