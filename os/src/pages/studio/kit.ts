// What one Studio OS feature adds to the app (features.ts lists them,
// product.tsx joins them). Each feature keeps its pages in its own folder,
// src/pages/studio/<feature>/, and exports one StudioUi.
import type { ReactNode } from "react";
import type { ProductRoute } from "../../app/page.tsx";
import type { UiProduct } from "../../app/registry.ts";
import type { IconName } from "../../components/Icons.tsx";
/** A page of the client portal (/p/studio/*), and optionally its tab. */
export interface PortalPage {
  /** Relative to /p/studio/: "" is the portal's home, "messages", "projects/:id"... */
  path: string;
  element: ReactNode;
  /** Its tab: bottom bar on phones, top tabs on desktop, in `order`. `more` puts it under "More". */
  tab?: { label: string; icon: IconName; order: number; more?: boolean };
}
export interface StudioUi {
  id: string;
  /** Pages inside the app's frame, each behind its module's guard (ModuleGuard, src/app/Guard.tsx). */
  routes?: ProductRoute[];
  settingsTabs?: NonNullable<UiProduct["settingsTabs"]>;
  /** Help: how its parts work. [heading, text]. */
  help?: [string, string][];
  /** Settings → Data: [entity, label]. */
  exports?: [string, string][];
  imports?: [string, string][];
  /** Where its records open, by kind. */
  links?: NonNullable<UiProduct["links"]>;
  /** Settings → AI and WhatsApp: names for its AI tasks, by task name. */
  aiTasks?: Record<string, string>;
  /** Its pages (and tabs) in the client portal. */
  portal?: PortalPage[];
  /** Tabs it adds to a client's page (Messages, Files, Access, Billing...). */
  clientTabs?: ClientTab[];
  /** Tabs it adds to a project's page (Requests, Deliverables, Reports...). */
  projectTabs?: ProjectTab[];
  /** Views it adds to a project's board, beside Table (Kanban, Timeline, Calendar). */
  projectViews?: ProjectView[];
  /** Actions it adds to each contact on a client's page (Copy portal link, Cancel access...). */
  contactActions?: ContactAction[];
}

/** A tab on a client's page, at /clients/:id/<id>, shown in `order` to roles that can open `module`. */
export interface ClientTab {
  id: string;
  label: string;
  order: number;
  module: string;
  element: (clientId: string) => ReactNode;
}

/** A tab on a project's page, at /projects/:id/<id>, shown in `order` to roles that can open `module`. */
export interface ProjectTab {
  id: string;
  label: string;
  order: number;
  module: string;
  element: (projectId: string) => ReactNode;
}

/** A view of a project's board, a tab beside Table at /projects/:id?view=<id>. It loads its own data (the board's query is shared and cached). */
export interface ProjectView {
  id: string;
  label: string;
  icon: IconName;
  order: number;
  element: (projectId: string) => ReactNode;
}

/** The contact an action is for. */
export interface ContactRef {
  id: string;
  client_id: string;
  name: string;
}

/** An action shown with each contact on a client's page, to roles that can open `module`. */
export interface ContactAction {
  id: string;
  order: number;
  module: string;
  element: (contact: ContactRef) => ReactNode;
}
