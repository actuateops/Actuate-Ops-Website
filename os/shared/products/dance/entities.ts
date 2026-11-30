// Dance OS's own kinds of record (students, classes, batches, attendance,
// fees, recitals...). List each in DANCE_ENTITIES and give it a module in
// the product's definition. Invoices and payments are shared.
//
// Names are per product: one here can share a name with another product's
// record ("customer", "booking") without clashing.

import type { EntityDef } from "../../schema.ts";

export const DANCE_ENTITIES: EntityDef[] = [];
