// The rules for generic writes (/api/r/...) to Studio OS's base records:
// clients, contacts, projects, stages, items and the notification log. The
// rules themselves are in core.ts, so features' own routes use the same
// ones. No other feature may add hooks for these kinds (index.ts joins
// hooks with Object.assign, so a second one would replace these).
//
// - A new contact gets its own portal key; turning their portal off or
//   removing them gives a new one. A client set to Left cancels every
//   contact's key.
// - An item's done_at follows its status, its stage must be on its project,
//   and its project's progress is worked out again whenever items change.
// - A client can't be deleted while it has projects (or invoices); a stage
//   can't while it has items. Deleting a project takes what's under it.
// - Only Studio OS writes the notification log (notify.ts).
import type { Hooks } from "../../../../hooks.ts";
import { HttpError } from "../../../../http.ts";
import type { StudioFeature } from "../../kit.ts";
import { createContact, createItem, createStage, removeClient, removeItem, removeProject, removeStage, updateClient, updateContact, updateItem } from "../../core.ts";
const logOnly = () => {
  throw new HttpError(403, "Studio OS writes the notification log itself when it messages a client, so it can't be changed by hand.");
};
export const recordHooks: Record<string, Hooks> = {
  client: {
    update: (env, id, patch, u) => updateClient(env, id, patch, u.id),
    remove: (env, id, u) => removeClient(env, id, u.id),
  },
  contact: {
    create: (env, data, u) => createContact(env, data, u.id),
    update: (env, id, patch, u) => updateContact(env, id, patch, u.id),
  },
  project: {
    remove: (env, id, u) => removeProject(env, id, u.id),
  },
  stage: {
    create: (env, data, u) => createStage(env, data, u.id),
    remove: (env, id, u) => removeStage(env, id, u.id),
  },
  item: {
    create: (env, data, u) => createItem(env, data, u.id),
    update: (env, id, patch, u) => updateItem(env, id, patch, u.id),
    remove: (env, id, u) => removeItem(env, id, u.id),
  },
  notification: { create: async () => logOnly(), update: async () => logOnly(), remove: async () => logOnly() },
};
export const recordsFeature: StudioFeature = {
  id: "records",
  hooks: recordHooks,
};
