// Projects (module "projects"): the Projects board of every project, and
// each project's board with its stages and items, edited in place, in bulk
// and by stage. The team API is ./api.ts; the record rules it uses are in
// core.ts (the records feature holds the generic writes' hooks).
import type { StudioFeature } from "../../kit.ts";
import { projectsApi } from "./api.ts";
export const projectsFeature: StudioFeature = {
  id: "projects",
  api: projectsApi,
};
