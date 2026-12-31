// Every registered product on the server, and the shared cores they can
// run on. worker/index.ts registers them once; shared code asks
// serverOf(env) (worker/products.ts) for the install's own. Each product's
// entry is in its own folder here; its id must match its pack in
// shared/products/.

import type { ServerCore, ServerProduct } from "../products.ts";
import { clinicCore } from "../clinic-site.ts";
import { dentalServer } from "./dental/index.ts";
import { caServer } from "./ca/index.ts";
import { eventsServer } from "./events/index.ts";
import { obgynServer } from "./obgyn/index.ts";
import { danceServer } from "./dance/index.ts";
import { jewelleryServer } from "./jewellery/index.ts";
import { studioServer } from "./studio/index.ts";

export const SERVER_CORES: ServerCore[] = [clinicCore];

export const SERVER_PRODUCTS: ServerProduct[] = [dentalServer, caServer, eventsServer, obgynServer, danceServer, jewelleryServer, studioServer];
