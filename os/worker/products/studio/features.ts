// Studio OS's features on the server, one line each, in the order their
// demo data is made (clients and projects first: the others put records in
// them). Each feature exports one StudioFeature from features/<id>/.
import type { StudioFeature } from "./kit.ts";
import { recordsFeature } from "./features/records/index.ts";
import { clientsFeature } from "./features/clients/index.ts";
import { projectsFeature } from "./features/projects/index.ts";
import { portalFeature } from "./features/portal/index.ts";
import { onboardFeature } from "./features/onboard/index.ts";
import { updatesFeature } from "./features/updates/index.ts";
import { threadsFeature } from "./features/threads/index.ts";
export const STUDIO_FEATURES: StudioFeature[] = [
  recordsFeature,
  clientsFeature,
  projectsFeature,
  portalFeature,
  onboardFeature,
  updatesFeature,
  threadsFeature,
];
