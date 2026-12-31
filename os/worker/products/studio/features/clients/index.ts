// Clients (module "clients"): the Clients board, each client's page and
// their contacts. The team API is ./api.ts; the record rules it uses are in
// core.ts (the records feature holds the generic writes' hooks).
import type { StudioFeature } from "../../kit.ts";
import { clientsApi } from "./api.ts";
export const clientsFeature: StudioFeature = {
  id: "clients",
  api: clientsApi,
};
