// The design kit page (/kit, not in the menu): every piece of Studio OS's
// kit with made-up sample data, for review. This entry also loads the
// Studio frame's styles (../frame.css: Figtree, the tokens and the frame,
// scoped to Studio), because features.ts loads it with the app and shared
// pages render in the Studio frame too. If this page is ever dropped, move
// that import to product.tsx.
import { lazy } from "react";
import { page } from "../../../app/page.tsx";
import { ModuleGuard } from "../../../app/Guard.tsx";
import type { StudioUi } from "../kit.ts";
import "../frame.css";
const DesignKit = lazy(() => import("./DesignKit.tsx").then((m) => ({ default: m.DesignKit })));
export const designKitUi: StudioUi = {
  id: "designkit",
  routes: [
    {
      path: "kit",
      element: page(
        <ModuleGuard module="dashboard">
          <DesignKit />
        </ModuleGuard>,
      ),
    },
  ],
};
