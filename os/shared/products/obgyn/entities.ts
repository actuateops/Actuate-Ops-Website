// OB/GYN OS's own kinds of record. Patients, doctors, rooms, services,
// appointments, prescriptions and consent forms come from the clinic core
// (shared/clinic/entities.ts), renamed in ./index.ts. Add OB/GYN's own here
// (a pregnancy, antenatal visits, scans, lab results...), list them in
// OBGYN_ENTITIES, and give each a module in the product's definition.
//
// Names are per product: one here can share a name with another product's
// record without clashing, but not with a clinic core record.

import type { EntityDef } from "../../schema.ts";

export const OBGYN_ENTITIES: EntityDef[] = [];
