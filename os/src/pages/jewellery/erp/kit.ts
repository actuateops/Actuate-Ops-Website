// What one of Jewellery OS's ERP modules adds to the app (erp/index.ts lists
// them; routes.tsx and product.tsx merge them in). Each module keeps its
// pages in its own folder, erp/<module>/, and exports one ErpUi.
import type { ProductRoute } from "../../../app/page.tsx";
import type { UiProduct } from "../../../app/registry.ts";

export interface ErpUi {
  id: string;
  /** Pages inside the app's frame, each wrapped in guarded(<module>, ...) from ../guard.tsx. */
  routes?: ProductRoute[];
  settingsTabs?: NonNullable<UiProduct["settingsTabs"]>;
  exports?: [string, string][];
  imports?: [string, string][];
  help?: [string, string][];
  /** Where its records open, by kind. */
  links?: NonNullable<UiProduct["links"]>;
  aiTasks?: Record<string, string>;
  /** Pages anyone with the link opens (printable tags, payment test page). */
  publicRoutes?: ProductRoute[];
}
