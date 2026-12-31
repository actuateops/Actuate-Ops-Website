// Every registered product, in the order demos and lists show them. A
// product is a folder here with its pack (definition, records, messages,
// AI workflows, lead kinds, website types), plus matching entries in
// worker/products/, src/products/ and scripts/shoot/. README.md, "Adding a
// product", has the list.

import type { ProductPack } from "./kit.ts";
import { dental } from "./dental/index.ts";
import { ca } from "./ca/index.ts";
import { events } from "./events/index.ts";
import { obgyn } from "./obgyn/index.ts";
import { dance } from "./dance/index.ts";
import { jewellery } from "./jewellery/index.ts";
import { studio } from "./studio/index.ts";

export const PACKS: ProductPack[] = [dental, ca, events, obgyn, dance, jewellery, studio];
