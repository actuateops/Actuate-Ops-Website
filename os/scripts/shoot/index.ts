// Each product's screenshot set (scripts/shoot.ts), one file per product.
import type { ShootProduct } from "./kit.ts";
import { dental } from "./dental.ts";
import { ca } from "./ca.ts";
import { events } from "./events.ts";
import { obgyn } from "./obgyn.ts";
import { dance } from "./dance.ts";
import { jewellery } from "./jewellery.ts";
import { studio } from "./studio.ts";

export type { ShootProduct } from "./kit.ts";
export const SHOOT: Record<string, ShootProduct> = Object.fromEntries([dental, ca, events, obgyn, dance, jewellery, studio].map((p) => [p.id, p]));
