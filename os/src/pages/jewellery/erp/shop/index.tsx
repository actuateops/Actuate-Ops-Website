// Jewellery OS's online shop in the app: the buyer's order page (public, from
// OrderView.tsx, owned by the shop website build) and the back office's
// online orders (owned by the shop back-office build).
import { lazy } from "react";
import { page } from "../../../../app/page.tsx";
import type { ErpUi } from "../kit.ts";

const ShopOrderView = lazy(() => import("./OrderView.tsx").then((m) => ({ default: m.ShopOrderView })));

export const shopUi: ErpUi = {
  id: "shop",
  publicRoutes: [{ path: "/p/shop/:token", element: page(<ShopOrderView />) }],
};
