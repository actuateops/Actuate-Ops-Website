// What each install's Worker is given: its own database, file store and
// settings (clients/<name>/wrangler.jsonc), plus secrets.

export interface Env {
  DB: D1Database;
  FILES?: R2Bucket;
  ASSETS?: Fetcher;
  AI?: Ai;
  /** Email for sign-in codes (Cloudflare Email Sending). */
  MAIL?: SendEmail;

  /** dental, ca or events. */
  PRODUCT: string;
  /** "1" on demo installs only: sample data, one-click sign-in, reset. */
  DEMO?: string;
  /** "1": apply migrations on the first request (demos and local development). */
  AUTO_MIGRATE?: string;
  TZ?: string;
  /** "1" to call AI models. Otherwise the rule-based fallbacks run. */
  AI_LIVE?: string;
  AI_MODEL?: string;
  AI_VISION_MODEL?: string;
  AI_GATEWAY?: string;
  /** The address sign-in codes come from (a domain set up for Email Sending). */
  MAIL_FROM?: string;
  /** The owner's email: the first person allowed to sign in to a new install. */
  OWNER_EMAIL?: string;
  /** The client's name and colour before set-up is finished (set by new-client). */
  BRAND_NAME?: string;
  BRAND_COLOUR?: string;
  /** The address public links use, e.g. https://app.smileline.in. Optional. */
  PUBLIC_URL?: string;

  /** Secret: signs public links (invoices, passes, portals). */
  LINK_SECRET?: string;
  /** WhatsApp Cloud API (secrets). Without them, WhatsApp runs in the built-in simulator. */
  WA_TOKEN?: string;
  WA_APP_SECRET?: string;
  WA_VERIFY_TOKEN?: string;
  WA_PHONE_ID?: string;
  WA_GRAPH_VERSION?: string;
  /** Online payments through Razorpay (secrets). Without them, the shop takes payments on a built-in test page that's clearly labelled as one. */
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  /** "1" on localhost only: sign-in codes are shown on screen instead of emailed. */
  DEV_SHOW_CODES?: string;
}
