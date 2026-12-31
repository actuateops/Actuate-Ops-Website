// Studio OS's records in the "projects" module: projects, their stages and items.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in PROJECTS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
export const PROJECTS_ENTITIES: EntityDef[] = [];
export const PROJECTS_PROTECTED: Record<string, string[]> = {};
