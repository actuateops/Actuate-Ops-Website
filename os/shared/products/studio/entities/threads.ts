// Studio OS's records in the "threads" module: threads and their posts.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in THREADS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
export const THREADS_ENTITIES: EntityDef[] = [];
export const THREADS_PROTECTED: Record<string, string[]> = {};
