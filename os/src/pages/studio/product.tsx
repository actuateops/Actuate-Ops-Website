// Studio OS in the app: Today, then each feature in features.ts joined on
// (its pages, Settings tabs, help, data lists, where its records open and
// its AI task names), as Jewellery OS joins its ERP modules. Its client
// portal (/p/studio/*) arrives with task 9, from the features' portal pages.
import { lazy } from "react";
import { page } from "../../app/page.tsx";
import { ModuleGuard } from "../../app/Guard.tsx";
import type { UiProduct } from "../../app/registry.ts";
import { STUDIO_UI } from "./features.ts";
const Today = lazy(() => import("./Today.tsx").then((m) => ({ default: m.Today })));
export const studioUi: UiProduct = {
  id: "studio",
  routes: [
    {
      path: "",
      element: page(
        <ModuleGuard module="dashboard">
          <Today />
        </ModuleGuard>,
      ),
    },
    ...STUDIO_UI.flatMap((f) => f.routes ?? []),
  ],
  settingsTabs: STUDIO_UI.flatMap((f) => f.settingsTabs ?? []),
  exports: [["invoice", "Invoices"], ["payment", "Payments"], ...STUDIO_UI.flatMap((f) => f.exports ?? [])],
  imports: STUDIO_UI.flatMap((f) => f.imports ?? []),
  help: [
    ["Today", "What's waiting for your team: messages that need a person, unread WhatsApp chats and, if your role has Billing, money still to collect. Each number comes from what's in Studio OS now, and opens the page it counts."],
    ...STUDIO_UI.flatMap((f) => f.help ?? []),
  ],
  links: Object.assign({}, ...STUDIO_UI.map((f) => f.links ?? {})),
  aiTasks: Object.assign({}, ...STUDIO_UI.map((f) => f.aiTasks ?? {})),
};
