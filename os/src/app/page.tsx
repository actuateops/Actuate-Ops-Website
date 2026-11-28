// Helpers for route tables (kept apart from the router, which imports the
// product route tables: no import cycle).

import { Suspense, type ReactNode } from "react";
import { Loading } from "../components/ui.tsx";

/** A lazily loaded page, with a loading line while it arrives. */
export const page = (node: ReactNode) => <Suspense fallback={<Loading />}>{node}</Suspense>;

export interface ProductRoute {
  /** Relative to the app root; "" is the dashboard. */
  path: string;
  element: ReactNode;
}
