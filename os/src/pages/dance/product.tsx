// Dance OS in the app. A stub so far: Today is the shared placeholder and
// the rest is the shared back office (WhatsApp, Needs a person, billing,
// team, settings). Its own pages go in this folder and in `routes` below,
// with its settings tab, set-up step, data lists, help and simulator
// examples (see src/app/registry.ts for every part).

import { lazy } from "react";
import { page } from "../../app/page.tsx";
import type { UiProduct } from "../../app/registry.ts";

const StubToday = lazy(() => import("../shared/StubToday.tsx").then((m) => ({ default: m.StubToday })));

export const danceUi: UiProduct = {
  id: "dance",
  routes: [{ path: "", element: page(<StubToday />) }],
  presets: () => [{ text: "Do you have a beginners' batch on weekends?" }, { text: "What are the fees for the Bollywood class?" }],
};
