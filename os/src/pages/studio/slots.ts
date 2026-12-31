// The places on Studio OS's pages where features add their parts: tabs on
// a client's page and a project's page, views of a project's board, and
// actions on a contact. Pages call these when they render (not when they
// load), so the feature list is always complete by then.
import type { ClientTab, ContactAction, ProjectTab, ProjectView } from "./kit.ts";
import { STUDIO_UI } from "./features.ts";

const byOrder = <T extends { order: number }>(list: T[]) => [...list].sort((a, b) => a.order - b.order);

export const clientTabs = (): ClientTab[] => byOrder(STUDIO_UI.flatMap((f) => f.clientTabs ?? []));
export const projectTabs = (): ProjectTab[] => byOrder(STUDIO_UI.flatMap((f) => f.projectTabs ?? []));
export const projectViews = (): ProjectView[] => byOrder(STUDIO_UI.flatMap((f) => f.projectViews ?? []));
export const contactActions = (): ContactAction[] => byOrder(STUDIO_UI.flatMap((f) => f.contactActions ?? []));
