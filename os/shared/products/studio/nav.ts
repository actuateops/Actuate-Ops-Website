// Studio OS's menu, one line per entry. A feature adds its line once its
// page works, in this order: Today, My work, Clients, Projects, Client
// messages, Approvals, Support, Meetings, Monthly reports, Proposals, Time,
// Billing, WhatsApp, Needs a person, Settings. Files, Access and Requests
// live on client and project pages, not here.
import { COMMON_NAV, type NavItem } from "../kit.ts";
export const STUDIO_NAV: NavItem[] = [
  COMMON_NAV.today,
  { to: "/clients", label: "Clients", icon: "users", module: "clients" },
  { to: "/projects", label: "Projects", icon: "briefcase", module: "projects" },
  { to: "/client-messages", label: "Client messages", icon: "chat", module: "threads" },
  COMMON_NAV.billing,
  COMMON_NAV.messages,
  COMMON_NAV.queue,
  COMMON_NAV.settings,
];
