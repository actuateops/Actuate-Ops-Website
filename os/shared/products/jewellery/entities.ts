// Jewellery OS's own kinds of record (customers, designs, orders, metal
// and stones, karigars' job work, repairs...). List each in
// JEWELLERY_ENTITIES and give it a module in the product's definition.
// Invoices and payments are shared.
//
// Names are per product: one here can share a name with another product's
// record ("customer", "booking") without clashing.

import type { EntityDef } from "../../schema.ts";

export const JEWELLERY_ENTITIES: EntityDef[] = [];
