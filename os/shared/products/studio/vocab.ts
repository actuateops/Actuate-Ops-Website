// Words several parts of Studio OS share: the services an agency sells, the
// systems a client gives the agency access to, priorities, and the colour
// names records store. The entity files (entities/), the playbooks and the
// design kit all read them from here, so they always agree.

export const SERVICES = [
  { value: "website", label: "Website" },
  { value: "branding", label: "Branding" },
  { value: "seo", label: "SEO" },
  { value: "marketing", label: "Digital marketing" },
  { value: "crm", label: "CRM" },
  { value: "ai_os", label: "AI OS" },
  { value: "other", label: "Other" },
] as const;
export type Service = (typeof SERVICES)[number]["value"];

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
