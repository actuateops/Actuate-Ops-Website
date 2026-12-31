// Studio OS's features on the server, one line each, in the order their
// demo data is made (clients and projects first: the others put records in
// them). Each feature exports one StudioFeature from features/<id>/.
import type { StudioFeature } from "./kit.ts";
import { recordsFeature } from "./features/records/index.ts";
import { onboardFeature } from "./features/onboard/index.ts";
export const STUDIO_FEATURES: StudioFeature[] = [
  recordsFeature,
  onboardFeature,
];
