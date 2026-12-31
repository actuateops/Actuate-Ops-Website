// The client portal's team side in the app: the portal actions on each
// contact of a client's page (Copy portal link, Send portal link, View as
// client, Cancel access). The portal itself is in ../portal/.
import { lazy, Suspense } from "react";
import type { StudioUi } from "../kit.ts";
const PortalActions = lazy(() => import("./PortalActions.tsx").then((m) => ({ default: m.PortalActions })));
export const portalTeamUi: StudioUi = {
  id: "portalteam",
  contactActions: [
    {
      id: "portal",
      order: 10,
      module: "clients",
      element: (contact) => (
        <Suspense fallback={null}>
          <PortalActions contact={contact} />
        </Suspense>
      ),
    },
  ],
  help: [["Client portal", "Each contact who can use the portal gets a private link that signs them in on their device: their projects, the steps you've shared and what you need from them. On a contact, Copy portal link or Send portal link gives them a link that works for 14 days; View as client shows the portal exactly as they see it, read-only; Cancel access stops all their links and sign-ins at once."]],
};
