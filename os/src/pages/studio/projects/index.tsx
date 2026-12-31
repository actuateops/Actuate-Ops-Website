// Projects in the app: the Projects board (/projects) and each project's
// page with its board (/projects/:id, ?view=<view>, /projects/:id/<tab>),
// behind the Projects module. Other features add board views and page tabs
// through slots.ts (projectViews, projectTabs).
import { lazy, type ReactNode } from "react";
import { page } from "../../../app/page.tsx";
import { ModuleGuard } from "../../../app/Guard.tsx";
import type { StudioUi } from "../kit.ts";
const ProjectsPage = lazy(() => import("./ProjectsPage.tsx").then((m) => ({ default: m.ProjectsPage })));
const ProjectPage = lazy(() => import("./ProjectPage.tsx").then((m) => ({ default: m.ProjectPage })));
const guarded = (node: ReactNode) => page(<ModuleGuard module="projects">{node}</ModuleGuard>);
export const projectsUi: StudioUi = {
  id: "projects",
  routes: [
    { path: "projects", element: guarded(<ProjectsPage />) },
    { path: "projects/:id", element: guarded(<ProjectPage />) },
    { path: "projects/:id/:tab", element: guarded(<ProjectPage />) },
  ],
  help: [
    ["Projects", "Every client's projects in one board, grouped by status. Change a project's status or lead in place; open a project for its board."],
    ["A project's board", "Each stage is a coloured group of items. Click a status, owner, priority or date to change it, or move with the arrow keys and press Enter. Tick items to change several at once from the bar at the bottom. \"Show to client\" puts an item in the client's portal; \"Team only\" keeps it with your team. Progress is the share of the project's items that are done."],
    ["Stages", "Add a stage under the board. Each stage's menu renames, recolours, moves or hides it from the client. Only an empty stage can be deleted."],
  ],
  links: {
    project: (id) => `/projects/${id}`,
    item: (_id, rec) => (rec?.parent_id ? `/projects/${rec.parent_id}` : null),
  },
};
