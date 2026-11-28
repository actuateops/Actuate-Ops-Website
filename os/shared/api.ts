// What the Worker and the app say to each other.

import type { ProductId } from "./products.ts";
import type { Rec } from "./schema.ts";

export interface Brand {
  /** The client's name as their staff, patients and customers see it. */
  name: string;
  short: string;
  colour: string;
  /** File id of the logo, if one is uploaded. */
  logo: string | null;
  tagline: string;
  /** Show "Powered by Suvriti" in the footer of public pages. */
  powered: boolean;
}

export interface Business {
  legal_name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  gstin: string;
  upi: string;
  website: string;
  review_link: string;
}

export interface Me {
  id: string;
  name: string;
  email: string;
  role: string;
  link_id: string | null;
}

export interface Boot {
  product: ProductId;
  productName: string;
  demo: boolean;
  brand: Brand;
  business: Business;
  modules: string[] | null;
  me: Me | null;
  setupDone: boolean;
  ai: { live: boolean };
  whatsapp: { connected: boolean; number: string };
  today: string;
  now: string;
  tz: string;
  /** Demo installs, signed out: one person per role to sign in as. */
  demoUsers?: { role: string; name: string }[];
  /** Demo installs: false while today's sample data is being made. */
  demoReady?: boolean;
  /** Public links work (LINK_SECRET is set). */
  links: boolean;
}

export interface ListResult<T = Record<string, unknown>> {
  items: Rec<T>[];
  total: number;
}

export interface UserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  phone: string;
  link_id: string | null;
  last_login_at: string | null;
}

export interface QueueItem {
  id: string;
  kind: string;
  title: string;
  detail: string;
  urgent: number;
  entity: string | null;
  entity_id: string | null;
  conversation_id: string | null;
  payload: Record<string, unknown> | null;
  status: string;
  created_at: string;
  resolved_at: string | null;
  outcome: string | null;
}

export interface Conversation {
  id: string;
  phone: string;
  name: string;
  entity: string | null;
  entity_id: string | null;
  last_at: string;
  last_text: string;
  unread: number;
  drafts: number;
}

export interface Message {
  id: string;
  conversation_id: string;
  direction: "in" | "out";
  kind: string;
  body: string;
  file_id: string | null;
  status: string;
  meta: Record<string, unknown> | null;
  created_at: string;
}

export type AiMode = "shadow" | "assisted" | "auto";

export interface AiWorkflow {
  id: string;
  label: string;
  about: string;
  /** What "Within limits" lets it do on its own. */
  auto: string;
}

export const AI_WORKFLOWS: Record<ProductId, AiWorkflow[]> = {
  dental: [
    { id: "replies", label: "WhatsApp replies", about: "Booking, moving and cancelling appointments from patients' messages.", auto: "Routine bookings, moves, cancellations and confirmations go out on their own. Anything clinical, unclear or about money waits for a person." },
    { id: "reminders", label: "Reminders and recalls", about: "Day-before reminders, six-monthly recalls and review requests.", auto: "Sent on schedule without a person." },
  ],
  ca: [
    { id: "documents", label: "Reading documents", about: "Sorting what clients send and reading each bill.", auto: "Bills that pass every check are accepted on their own. Anything that fails a check waits for a person." },
    { id: "reminders", label: "Reminders to clients", about: "Messages asking for missing documents and unpaid fees.", auto: "Sent on schedule without a person." },
  ],
  events: [
    { id: "enquiries", label: "Enquiry replies", about: "First replies to new enquiries on WhatsApp.", auto: "The first reply goes out on its own. Prices and promises always wait for a person." },
    { id: "rsvp", label: "Guest RSVPs", about: "Reading guests' yes/no replies and sending their passes.", auto: "Clear yes or no answers are recorded and answered on their own. Unclear ones wait for a person." },
    { id: "reminders", label: "Reminders", about: "Payment milestone reminders to customers and RSVP reminders to guests.", auto: "Sent on schedule without a person." },
  ],
};

export const AI_MODES: { value: AiMode; label: string; about: string }[] = [
  { value: "shadow", label: "Shadow", about: "It drafts; nothing is sent. Your team replies as usual and can compare." },
  { value: "assisted", label: "Assisted", about: "It drafts; a person approves each one with one click." },
  { value: "auto", label: "Within limits", about: "Routine cases go on their own; everything else waits for a person." },
];
