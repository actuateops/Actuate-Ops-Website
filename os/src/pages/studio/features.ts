// Studio OS's features in the app, one line each. Each feature exports one
// StudioUi from src/pages/studio/<feature>/.
import type { StudioUi } from "./kit.ts";
import { designKitUi } from "./designkit/index.tsx";
import { clientsUi } from "./clients/index.tsx";
import { projectsUi } from "./projects/index.tsx";
import { portalTeamUi } from "./portalteam/index.tsx";
import { onboardUi } from "./onboard/index.tsx";
import { playbooksUi } from "./playbooks/index.tsx";
import { threadsUi } from "./threads/index.tsx";
import { viewsUi } from "./views/index.tsx";
export const STUDIO_UI: StudioUi[] = [
  designKitUi,
  clientsUi,
  projectsUi,
  portalTeamUi,
  onboardUi,
  playbooksUi,
  threadsUi,
  viewsUi,
];
