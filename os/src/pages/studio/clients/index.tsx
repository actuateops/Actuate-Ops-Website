// Clients in the app: the Clients board (/clients) and each client's page
// (/clients/:id and /clients/:id/<tab>), behind the Clients module. The
// new-client wizard owns /clients/new; other features add tabs to the
// client's page and actions to each contact through slots.ts.
import { lazy, type ReactNode } from "react";
import { page } from "../../../app/page.tsx";
import { ModuleGuard } from "../../../app/Guard.tsx";
import type { StudioUi } from "../kit.ts";
const ClientsPage = lazy(() => import("./ClientsPage.tsx").then((m) => ({ default: m.ClientsPage })));
const ClientPage = lazy(() => import("./ClientPage.tsx").then((m) => ({ default: m.ClientPage })));
const guarded = (node: ReactNode) => page(<ModuleGuard module="clients">{node}</ModuleGuard>);
export const clientsUi: StudioUi = {
  id: "clients",
  routes: [
    { path: "clients", element: guarded(<ClientsPage />) },
    { path: "clients/:id", element: guarded(<ClientPage />) },
    { path: "clients/:id/:tab", element: guarded(<ClientPage />) },
  ],
  help: [
    ["Clients", "Every client in a board grouped by status, with their account manager, the services they buy, progress across their work, the next due date, who the work is waiting on (your team, or the client) and how many of their people use the portal. Change a status or manager in place."],
    ["A client's page", "Projects shows each project's progress and the stage it's in; open one for its board. Contacts lists the people you work with: who can approve work, who can use the portal and how they get updates. Details holds the company's details, the details bills use and internal notes."],
    ["Removing a contact", "A removed contact stops getting updates, and their portal links and sign-ins stop working at once. Messages already sent to them stay in the log."],
  ],
  links: {
    client: (id) => `/clients/${id}`,
    contact: (_id, rec) => (rec?.parent_id ? `/clients/${rec.parent_id}/contacts` : null),
  },
};
