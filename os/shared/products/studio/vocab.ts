// Words several parts of Studio OS share: the services an agency sells, the
// systems a client gives the agency access to, priorities, and the colour
// names records store. The entity files (entities/), the playbooks and the
// design kit all read them from here, so they always agree.

// The services are Actuate Ops' own list, as actuateops.com sells them
// (web/src/data/town/services.ts: each name and line used as written), plus
// CRM and sales tools, the AI OS (its own page, /ai-os) and Other, for work
// that fits none of them. They're in the order of SERVICE_GROUPS. The first
// seven ids (website, branding, seo, marketing, crm, ai_os and other) stay
// as they were, so saved records and the demo data stay valid.
export const SERVICES = [
  // Build
  { value: "website", label: "Website design and development", line: "Fast, accessible websites that are easy for you to update." },
  { value: "store", label: "Online stores", line: "Catalogue, cart and payments, linked to your stock." },
  { value: "webapp", label: "Web apps and portals", line: "Customer portals, booking systems and internal tools." },
  { value: "mobile", label: "Mobile apps", line: "Native iOS and Android apps, from first sketch to the app stores." },
  { value: "crm", label: "CRM and sales tools", line: "Enquiries, customers and follow-ups in one place, set up around how your team sells." },
  // Grow
  { value: "seo", label: "SEO", line: "Rank on Google for what your customers actually search." },
  { value: "aeo", label: "AEO", line: "Get named in ChatGPT, Gemini and Google's AI answers." },
  { value: "marketing", label: "Digital marketing", line: "Ads, social media, email and WhatsApp campaigns." },
  { value: "content", label: "Content and copywriting", line: "Pages, posts and guides in your voice." },
  { value: "local", label: "Local listings", line: "Google Business Profile, maps and reviews in order." },
  // Design
  { value: "branding", label: "Brand identity", line: "Logo, colours, type and a simple brand guide." },
  { value: "uiux", label: "UI and UX design", line: "Screens that are clear on the first visit." },
  { value: "graphics", label: "Graphics and video", line: "Social posts, banners and short product videos." },
  // Data
  { value: "dashboards", label: "Dashboards and reports", line: "Sales, stock, cash and customers, updated every day." },
  { value: "integrations", label: "Integrations", line: "Connect the tools you already use so data is typed once." },
  { value: "migration", label: "Data clean-up and migration", line: "Move from spreadsheets and old software without losing history." },
  // Care
  { value: "hosting", label: "Hosting and care", line: "Fast hosting, updates and monitoring, handled for you." },
  { value: "security", label: "Security and backups", line: "Sign-in, permissions and daily backups done properly." },
  { value: "support", label: "Support", line: "A named person to message when something needs changing." },
  // AI OS
  { value: "ai_os", label: "AI OS", line: "One system for your business, made of modules, with AI helpers that bring every important decision to a person." },
  // Other
  { value: "other", label: "Other", line: "Work that fits none of the services above, planned from a short general playbook." },
] as const;
export type Service = (typeof SERVICES)[number]["value"];

/**
 * The services in groups, as the website shows them: Build, Grow, Design,
 * Data and Care, each with its line from actuateops.com; the AI OS, whose
 * line is its page's title; and Other. Every service is in exactly one
 * group, and the groups list them in the order of SERVICES.
 */
export const SERVICE_GROUPS = [
  { id: "build", label: "Build", line: "Websites, stores and apps your customers enjoy using.", services: ["website", "store", "webapp", "mobile", "crm"] },
  { id: "grow", label: "Grow", line: "Get found, get chosen, get the enquiry.", services: ["seo", "aeo", "marketing", "content", "local"] },
  { id: "design", label: "Design", line: "A look and feel people remember.", services: ["branding", "uiux", "graphics"] },
  { id: "data", label: "Data", line: "See your business on one screen.", services: ["dashboards", "integrations", "migration"] },
  { id: "care", label: "Care", line: "We keep it running, safe and up to date.", services: ["hosting", "security", "support"] },
  { id: "ai_os", label: "AI OS", line: "Your own AI OS, one module at a time.", services: ["ai_os"] },
  { id: "other", label: "Other", line: "Anything else we agree to do for a client.", services: ["other"] },
] as const satisfies readonly { id: string; label: string; line: string; services: readonly Service[] }[];
export type ServiceGroup = (typeof SERVICE_GROUPS)[number]["id"];

/** A service's label, or the value itself when it isn't in the list. */
export const serviceLabelOf = (service: string): string => SERVICES.find((s) => s.value === service)?.label ?? service;
/** A service's one-line description, or "" when it isn't in the list. */
export const serviceLineOf = (service: string): string => SERVICES.find((s) => s.value === service)?.line ?? "";
/** The group a service is in; Other when it isn't in the list. */
export const groupOf = (service: string) => SERVICE_GROUPS.find((g) => (g.services as readonly string[]).includes(service)) ?? SERVICE_GROUPS[SERVICE_GROUPS.length - 1]!;

export const ACCESS_SYSTEMS = [
  { value: "search_console", label: "Google Search Console" },
  { value: "registrar", label: "Domain registrar" },
  { value: "dns", label: "DNS" },
  { value: "email", label: "Email settings" },
  { value: "gbp", label: "Google Business Profile" },
  { value: "analytics", label: "Google Analytics" },
  { value: "meta", label: "Meta Business (Facebook and Instagram)" },
  { value: "whatsapp", label: "WhatsApp Business" },
  { value: "hosting", label: "Website hosting" },
  { value: "ads", label: "Google Ads" },
  { value: "other", label: "Something else" },
] as const;
export type AccessSystem = (typeof ACCESS_SYSTEMS)[number]["value"];

export const PRIORITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "critical", label: "Critical" },
] as const;
export type Priority = (typeof PRIORITIES)[number]["value"];

/** Every status of every Studio record names one of these; the design kit gives each its fill and text colour. */
export const STATUS_COLOURS = ["grey", "orange", "red", "purple", "blue", "green", "dark"] as const;
export type StatusColour = (typeof STATUS_COLOURS)[number];

/** Stage (board group) colours: a bright strip, and a darker shade for the group's title. */
export const GROUP_COLOURS = ["blue", "purple", "green", "orange", "red", "teal", "pink", "navy", "brown", "grey"] as const;
export type GroupColour = (typeof GROUP_COLOURS)[number];
