// The client portal's team side: each contact's portal link (copy or
// send), Cancel access, and the state the contact actions show. The portal
// itself (its API and pages) is in ../../portal/ and src/pages/studio/portal/.
import type { StudioFeature } from "../../kit.ts";
import { portalTeamApi } from "./api.ts";
export const portalFeature: StudioFeature = {
  id: "portal",
  api: portalTeamApi,
};
