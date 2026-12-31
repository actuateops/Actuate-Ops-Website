// Studio OS's records in the "clients" module: clients, contacts and the notification log.
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in CLIENTS_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef } from "../../../schema.ts";
export const CLIENTS_ENTITIES: EntityDef[] = [];
export const CLIENTS_PROTECTED: Record<string, string[]> = {};
