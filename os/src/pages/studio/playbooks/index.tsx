// Settings → Playbooks (owners; Settings is theirs): each service's
// playbook, an edited copy that replaces it for new projects, and the way
// back to the built-in one.
import { lazy } from "react";
import { page } from "../../../app/page.tsx";
import type { StudioUi } from "../kit.ts";
const PlaybooksTab = lazy(() => import("./PlaybooksTab.tsx").then((m) => ({ default: m.PlaybooksTab })));
export const playbooksUi: StudioUi = {
  id: "playbooks",
  settingsTabs: [{ id: "playbooks", label: "Playbooks", panel: () => page(<PlaybooksTab />) }],
  help: [
    ["Playbooks", "Settings, then Playbooks, shows what a new project of each service starts with: stages, board items with their days, work the client approves, requests and the access you need. Edit a copy to change it for new projects; projects already made keep their boards. Use the built-in one again to go back."],
  ],
};
