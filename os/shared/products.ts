// The three products. Each is a set of modules, roles and menus on the same
// platform. A client's install runs one product; its owner can switch
// optional modules off in Settings.

export type ProductId = "dental" | "ca" | "events";
export type Access = "edit" | "view";

export interface ModuleDef {
  id: string;
  label: string;
  /** What it does, shown in Settings next to its switch. */
  about: string;
  /** Core modules can't be switched off. */
  core?: boolean;
}

export interface RoleDef {
  id: string;
  label: string;
  about: string;
  /** Admins also manage settings, branding and the team. */
  admin?: boolean;
  access: Record<string, Access> | "all";
}

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  module: string;
}

export interface ProductDef {
  id: ProductId;
  name: string;
  tagline: string;
  /** The people the business serves, as the app calls them. */
  customer: { entity: string; one: string; many: string };
  modules: ModuleDef[];
  roles: RoleDef[];
  nav: NavItem[];
  demo: { name: string; short: string; colour: string; city: string; owner: string };
}

const common = {
  messages: { id: "messages", label: "WhatsApp", about: "One inbox for WhatsApp, with AI drafting replies for your team to approve." },
  queue: { id: "queue", label: "Needs a person", about: "Everything waiting for a person: drafts to approve, urgent messages, checks that failed.", core: true },
  billing: { id: "billing", label: "Billing", about: "Invoices, receipts and UPI payment links in your name." },
  reports: { id: "reports", label: "Reports", about: "Collections, workload and trends." },
  team: { id: "team", label: "Team", about: "Who can sign in and what each role can do.", core: true },
  settings: { id: "settings", label: "Settings", about: "Brand, business details, modules and messages.", core: true },
  dashboard: { id: "dashboard", label: "Today", about: "The day at a glance.", core: true },
};

export const PRODUCTS: Record<ProductId, ProductDef> = {
  dental: {
    id: "dental",
    name: "Dental OS",
    tagline: "End-to-end dental clinic management",
    customer: { entity: "patient", one: "patient", many: "patients" },
    modules: [
      common.dashboard,
      { id: "calendar", label: "Calendar", about: "Appointments by dentist and chair, with a booking page for patients.", core: true },
      { id: "patients", label: "Patients", about: "Patient records with medical alerts, history and documents.", core: true },
      { id: "clinical", label: "Clinical", about: "Dental chart, treatment plans, clinical notes, prescriptions and consent forms." },
      common.billing,
      { id: "lab", label: "Lab orders", about: "Crowns, dentures and aligners, tracked from sent to fitted." },
      { id: "stock", label: "Stock", about: "Consumables with low-stock alerts." },
      common.messages,
      common.queue,
      common.reports,
      common.team,
      common.settings,
    ],
    roles: [
      { id: "owner", label: "Owner", about: "Everything, including settings, brand and team.", admin: true, access: "all" },
      {
        id: "dentist",
        label: "Dentist",
        about: "Calendar, patients and all clinical records. Sees billing.",
        access: { dashboard: "view", calendar: "edit", patients: "edit", clinical: "edit", billing: "view", lab: "edit", stock: "view", messages: "view", queue: "edit", reports: "view" },
      },
      {
        id: "frontdesk",
        label: "Front desk",
        about: "Calendar, patients, billing, WhatsApp, lab orders and stock. Reads clinical records.",
        access: { dashboard: "view", calendar: "edit", patients: "edit", clinical: "view", billing: "edit", lab: "edit", stock: "edit", messages: "edit", queue: "edit", reports: "view" },
      },
      {
        id: "assistant",
        label: "Assistant",
        about: "Sees the calendar and patients; keeps stock and lab orders.",
        access: { dashboard: "view", calendar: "view", patients: "view", clinical: "view", lab: "edit", stock: "edit", queue: "view" },
      },
    ],
    nav: [
      { to: "/", label: "Today", icon: "home", module: "dashboard" },
      { to: "/calendar", label: "Calendar", icon: "calendar", module: "calendar" },
      { to: "/patients", label: "Patients", icon: "users", module: "patients" },
      { to: "/messages", label: "WhatsApp", icon: "chat", module: "messages" },
      { to: "/queue", label: "Needs a person", icon: "inbox", module: "queue" },
      { to: "/billing", label: "Billing", icon: "receipt", module: "billing" },
      { to: "/lab", label: "Lab orders", icon: "flask", module: "lab" },
      { to: "/stock", label: "Stock", icon: "box", module: "stock" },
      { to: "/reports", label: "Reports", icon: "chart", module: "reports" },
      { to: "/settings", label: "Settings", icon: "settings", module: "settings" },
    ],
    demo: { name: "Smileline Dental", short: "Smileline", colour: "#0f766e", city: "Jayanagar, Bengaluru", owner: "Dr Ananya Rao" },
  },
  ca: {
    id: "ca",
    name: "CA OS",
    tagline: "End-to-end CA firm management",
    customer: { entity: "client", one: "client", many: "clients" },
    modules: [
      common.dashboard,
      { id: "clients", label: "Clients", about: "Every client with their PAN, GSTINs, services and fees.", core: true },
      { id: "compliance", label: "Compliance calendar", about: "Due dates for every client and service, with who's on each.", core: true },
      { id: "work", label: "Work", about: "Tasks, checklists, partner review and timesheets." },
      { id: "documents", label: "Documents", about: "Upload links for clients, AI that sorts and reads what arrives, reminders for what's missing." },
      { id: "gst", label: "GST month-end", about: "Purchase and sales registers, checks, the GSTR-2B match and Tally export." },
      { id: "notices", label: "Notices", about: "GST and income tax notices with reply dates and AI summaries." },
      { id: "dsc", label: "DSC register", about: "Digital signatures, who holds them and when they expire." },
      { ...common.billing, about: "Fee invoices with GST, retainers and receipts." },
      common.messages,
      common.queue,
      common.reports,
      common.team,
      common.settings,
    ],
    roles: [
      { id: "partner", label: "Partner", about: "Everything, including sign-off, settings and team.", admin: true, access: "all" },
      {
        id: "manager",
        label: "Manager",
        about: "All client work, billing and reports.",
        access: { dashboard: "view", clients: "edit", compliance: "edit", work: "edit", documents: "edit", gst: "edit", notices: "edit", dsc: "edit", billing: "edit", messages: "edit", queue: "edit", reports: "view" },
      },
      {
        id: "staff",
        label: "Staff",
        about: "Client work: compliance, tasks, documents, GST and notices. Sees clients.",
        access: { dashboard: "view", clients: "view", compliance: "edit", work: "edit", documents: "edit", gst: "edit", notices: "edit", dsc: "view", messages: "view", queue: "edit" },
      },
      {
        id: "article",
        label: "Article assistant",
        about: "Tasks, documents and GST registers.",
        access: { dashboard: "view", clients: "view", compliance: "view", work: "edit", documents: "edit", gst: "edit", queue: "view" },
      },
    ],
    nav: [
      { to: "/", label: "Today", icon: "home", module: "dashboard" },
      { to: "/clients", label: "Clients", icon: "briefcase", module: "clients" },
      { to: "/compliance", label: "Compliance", icon: "calendar", module: "compliance" },
      { to: "/work", label: "Work", icon: "checklist", module: "work" },
      { to: "/documents", label: "Documents", icon: "file", module: "documents" },
      { to: "/gst", label: "GST month-end", icon: "scale", module: "gst" },
      { to: "/notices", label: "Notices", icon: "alert", module: "notices" },
      { to: "/dsc", label: "DSC register", icon: "key", module: "dsc" },
      { to: "/billing", label: "Billing", icon: "receipt", module: "billing" },
      { to: "/messages", label: "WhatsApp", icon: "chat", module: "messages" },
      { to: "/queue", label: "Needs a person", icon: "inbox", module: "queue" },
      { to: "/reports", label: "Reports", icon: "chart", module: "reports" },
      { to: "/settings", label: "Settings", icon: "settings", module: "settings" },
    ],
    demo: { name: "Mehra Rao & Associates", short: "MRA", colour: "#1d4ed8", city: "Ahmedabad", owner: "CA Kavita Mehra" },
  },
  events: {
    id: "events",
    name: "Event OS",
    tagline: "End-to-end platform for event management companies",
    customer: { entity: "customer", one: "customer", many: "customers" },
    modules: [
      common.dashboard,
      { id: "enquiries", label: "Enquiries", about: "Every lead from WhatsApp and the website, with AI pulling out the date, guests and budget.", core: true },
      { id: "proposals", label: "Proposals", about: "Branded proposals from your price list, with margins and online acceptance." },
      { id: "events", label: "Events", about: "Functions, planning, run sheets and the event-day view.", core: true },
      { id: "vendors", label: "Vendors", about: "Your vendor list, bookings per event and what's owed." },
      { id: "guests", label: "Guests", about: "Guest lists, RSVPs on WhatsApp, rooms and QR check-in." },
      { id: "work", label: "Planning", about: "Tasks and checklists per event." },
      { ...common.billing, label: "Money", about: "Customer invoices and payment milestones, vendor payments, expenses and profit per event." },
      common.messages,
      common.queue,
      common.reports,
      common.team,
      common.settings,
    ],
    roles: [
      { id: "owner", label: "Owner", about: "Everything, including money, settings and team.", admin: true, access: "all" },
      {
        id: "manager",
        label: "Event manager",
        about: "Enquiries, proposals, events, vendors, guests and money.",
        access: { dashboard: "view", enquiries: "edit", proposals: "edit", events: "edit", vendors: "edit", guests: "edit", work: "edit", billing: "edit", messages: "edit", queue: "edit", reports: "view" },
      },
      {
        id: "coordinator",
        label: "Coordinator",
        about: "Events, guests, run sheets and check-in. Sees vendors.",
        access: { dashboard: "view", enquiries: "view", events: "edit", vendors: "view", guests: "edit", work: "edit", messages: "view", queue: "edit" },
      },
    ],
    nav: [
      { to: "/", label: "Today", icon: "home", module: "dashboard" },
      { to: "/enquiries", label: "Enquiries", icon: "spark", module: "enquiries" },
      { to: "/proposals", label: "Proposals", icon: "file", module: "proposals" },
      { to: "/events", label: "Events", icon: "calendar", module: "events" },
      { to: "/vendors", label: "Vendors", icon: "store", module: "vendors" },
      { to: "/checkin", label: "Check-in", icon: "qr", module: "guests" },
      { to: "/billing", label: "Money", icon: "receipt", module: "billing" },
      { to: "/messages", label: "WhatsApp", icon: "chat", module: "messages" },
      { to: "/queue", label: "Needs a person", icon: "inbox", module: "queue" },
      { to: "/reports", label: "Reports", icon: "chart", module: "reports" },
      { to: "/settings", label: "Settings", icon: "settings", module: "settings" },
    ],
    demo: { name: "Utsav Weddings & Events", short: "Utsav", colour: "#be185d", city: "Jaipur", owner: "Rhea Kapoor" },
  },
};

export const productOf = (id: string | undefined): ProductDef => PRODUCTS[(id as ProductId) in PRODUCTS ? (id as ProductId) : "dental"];

/** What a role may do in a module, given which modules are switched on. */
export function accessTo(product: ProductDef, roleId: string, module: string, enabled: string[] | null): Access | null {
  const mod = product.modules.find((m) => m.id === module);
  if (!mod) return null;
  if (enabled && !mod.core && !enabled.includes(module)) return null;
  const role = product.roles.find((r) => r.id === roleId);
  if (!role) return null;
  if (role.access === "all") return "edit";
  if (module === "settings" || module === "team") return role.admin ? "edit" : null;
  return role.access[module] ?? null;
}

export const isAdmin = (product: ProductDef, roleId: string) => product.roles.find((r) => r.id === roleId)?.admin === true;
