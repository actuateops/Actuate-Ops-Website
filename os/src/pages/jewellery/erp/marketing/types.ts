// What the campaigns and loyalty API returns (worker/products/jewellery/erp/
// marketing/api.ts), as the app's pages read it.
import type { Rec } from "../../../../../shared/schema.ts";

export type AiMode = "shadow" | "assisted" | "auto";
export type LinkKind = "none" | "shop" | "consult" | "me";

export interface LoyaltySettings {
  on: boolean;
  per_100: number;
  basis: "making" | "value";
  point_value: number;
  max_pct: number;
  expiry_months: number;
  min_balance: number;
  started: string;
}

export interface CampaignRow {
  id: string;
  name: string;
  segment: string;
  segment_label: string;
  status: string;
  status_label: string;
  send_on: string;
  audience: number | null;
  sent: number | null;
  replies: number | null;
  updated_at: string;
}

export interface Suggestion {
  id: string;
  title: string;
  detail: string;
  segment: string;
  count: number;
  draft: { name: string; segment: string; text: string; link: LinkKind };
}

export interface Summary {
  today: string;
  mode: AiMode;
  stats: { said_yes: number; customers: number; sent_this_month: number; messages_this_month: number; replies_this_month: number; points_outstanding: number; points_value: number; points_on: boolean };
  suggestions: Suggestion[];
  campaigns: CampaignRow[];
  segments: { value: string; label: string; about: string }[];
  links: { value: LinkKind; label: string }[];
  max_text: number;
}

export interface Preview {
  text: string;
  to: string | null;
  template: string;
  count: number;
  sample: string[];
  left_out: number;
}

export interface Campaign {
  name: string;
  segment: string;
  template: string;
  text: string;
  link: LinkKind;
  send_on: string;
  audience: number | null;
  sent: number | null;
  replies: number | null;
  sent_by: string;
  status: "draft" | "scheduled" | "sent" | "cancelled";
  sent_at?: string;
  mode?: AiMode;
}

export interface CampaignView {
  campaign: Rec<Campaign>;
  status_label: string;
  segment_label: string;
  link_label: string;
  preview: Preview | null;
  replies: { conversation_id: string; name: string; phone: string; at: string; text: string }[];
  mode: AiMode;
  sent_by_name: string;
  shop_on: boolean;
  links_on: boolean;
}

export interface Loyalty {
  settings: LoyaltySettings;
  totals: { earned: number; used: number; expired: number; balance: number; value: number; holders: number };
  top: { id: string; name: string; points: number; phone: string; value: number }[];
  recent: { id: string; customer_id: string; customer_name: string; date: string; kind: string; kind_label: string; points: number; note: string; invoice_id: string }[];
}

export interface CustomerPoints {
  balance: number;
  value: number;
  point_value: number;
  on: boolean;
  expiry_months: number;
  expiring: { points: number; on: string } | null;
  offers_ok: boolean;
  stopped: string | null;
  history: { id: string; date: string; kind: string; points: number; note: string; invoice_id: string; invoice_number: string }[];
}

export interface BillPoints {
  earned: number;
  will_earn: number;
  used: number;
  basis: "making" | "value";
  check: { balance: number; usable: number; point_value: number; cap: number; used_here: number; reason: string | null };
}

export const MODE_LINE: Record<AiMode, string> = {
  auto: "Campaigns are set to go when you send them (Within limits).",
  assisted: "Campaigns are set to Assisted: sending makes the messages as one batch in Needs a person, and they go when someone approves it there.",
  shadow: "Campaigns are set to Shadow, so nothing would go. Change it in Settings, AI and WhatsApp, to send one.",
};

/** "+120" or "−40", with a real minus sign. */
export const signed = (n: number) => (n > 0 ? `+${n.toLocaleString("en-IN")}` : n < 0 ? `−${Math.abs(n).toLocaleString("en-IN")}` : "0");
export const pts = (n: number) => `${n.toLocaleString("en-IN")} ${Math.abs(n) === 1 ? "point" : "points"}`;

/** A moment as the person's own clock shows it: "Sat 14 Nov, 4:30 pm". */
export const whenAt = (iso: string) => new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).replace(/\s?(am|pm)$/i, (m) => m.toLowerCase());
