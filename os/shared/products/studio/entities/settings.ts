// Studio OS's records in the "settings" module: saved service playbooks.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in SETTINGS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
export const SETTINGS_ENTITIES: EntityDef[] = [];
export const SETTINGS_PROTECTED: Record<string, string[]> = {};
