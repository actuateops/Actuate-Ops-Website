// Studio OS's features in the app, one line each. Each feature exports one
// StudioUi from src/pages/studio/<feature>/.
import type { StudioUi } from "./kit.ts";
import { designKitUi } from "./designkit/index.tsx";
import { onboardUi } from "./onboard/index.tsx";
import { playbooksUi } from "./playbooks/index.tsx";
export const STUDIO_UI: StudioUi[] = [designKitUi, onboardUi, playbooksUi];
