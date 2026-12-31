// The client portal's one public route, /p/studio/*, loaded only when it's
// opened (product.tsx lists it). Its own pages are in PortalApp.tsx; each
// feature adds pages and tabs through its StudioUi's `portal` list, with
// the pages in src/pages/studio/portal/<feature>/.
import { lazy } from "react";
import { page } from "../../../app/page.tsx";
import type { ProductRoute } from "../../../app/page.tsx";
const PortalApp = lazy(() => import("./PortalApp.tsx").then((m) => ({ default: m.PortalApp })));
export const portalRoute: ProductRoute = { path: "/p/studio/*", element: page(<PortalApp />) };
