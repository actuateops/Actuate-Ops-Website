// The new-client wizard at /clients/new (the Clients board's "Add a client"
// opens it): Step 1 of 4 to Step 4 of 4, then the new client's page.
import { lazy } from "react";
import { page } from "../../../app/page.tsx";
import { ModuleGuard } from "../../../app/Guard.tsx";
import type { StudioUi } from "../kit.ts";
const NewClient = lazy(() => import("./NewClient.tsx").then((m) => ({ default: m.NewClient })));
export const onboardUi: StudioUi = {
  id: "onboard",
  routes: [
    {
      path: "clients/new",
      element: page(
        <ModuleGuard module="clients">
          <NewClient />
        </ModuleGuard>,
      ),
    },
  ],
  help: [
    ["Adding a client", "Clients, then Add a client, sets up a new client in four steps: the company, its people (who can approve work and who can use the portal), the services you'll do, and a check of everything before it's made. Each service becomes a project built from its playbook: its stages, board items with dates, the work the client approves, what you'll ask them for and the access you need. Nothing is sent to the client."],
  ],
};
