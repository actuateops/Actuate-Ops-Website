// Updates on board items (task 6): the team's discussion on an item, with
// @mentions and files, and its activity. See api.ts.
import type { StudioFeature } from "../../kit.ts";
import { updatesApi } from "./api.ts";
import { seedUpdates } from "./seed.ts";
export const updatesFeature: StudioFeature = {
  id: "updates",
  api: updatesApi,
  seed: seedUpdates,
};
