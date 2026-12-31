// The access steps several playbooks share. Each asks the client to add our
// team email (or our business, on Meta) with a named role, or to give
// read-only access, and says where to click. None asks for a password or a
// code, and none needs one: the client stays the owner and can remove us.
//
// The menu names were checked against each product's help pages on
// 31 December 2026 (docs/studio/log/task-8a.md lists the sources). Products
// rename their menus often, so check them again before a client sees them.
import type { PlaybookAccess } from "./types.ts";

/** Numbered steps, one per line: "1. …\n2. …". */
export const steps = (...lines: string[]) => lines.map((line, i) => `${i + 1}. ${line}`).join("\n");

const SEARCH_CONSOLE_HOW = steps(
  "Open Google Search Console (search.google.com/search-console) and choose your website's property.",
  "Click Settings, then Users and permissions. Only the property's owners see this page; if you can't find it, tell us who set up Search Console.",
  "Click Add user and enter our team email.",
  "Under Permission, choose Full, then click Add.",
  "Not using Search Console yet? Tell us. Once we have DNS access we'll verify your domain and add your company's Google account as an owner.",
);

export const SEARCH_CONSOLE: PlaybookAccess = {
  system: "search_console",
  what: "Full permission on your website's Search Console property, for our team email",
  how: SEARCH_CONSOLE_HOW,
};

export const BUSINESS_PROFILE: PlaybookAccess = {
  system: "gbp",
  what: "Manager access to your Google Business Profile, for our team email (you stay the owner)",
  how: steps(
    "Sign in to the Google account that manages your business, then search Google for your business name.",
    "On your Business Profile, click More (the three dots), then Business Profile settings, then People and access.",
    "Click Add and enter our team email.",
    "Under Access, choose Manager, then click Invite.",
    "If your browser doesn't show this option, try the same steps in the Google Maps app on your phone.",
  ),
};

export const ANALYTICS: PlaybookAccess = {
  system: "analytics",
  what: "Editor role on your website's Google Analytics property, for our team email",
  how: steps(
    "Open Google Analytics (analytics.google.com) and choose your website's property.",
    "Click Admin (the gear at the bottom left).",
    "Under Property, click Access management.",
    "Click + at the top right, then Add users, and enter our team email.",
    "Choose the Editor role, then click Add.",
    "No Analytics yet? Tell us, and we'll set it up in your company's account so you own the data.",
  ),
};

export const GOOGLE_ADS: PlaybookAccess = {
  system: "ads",
  what: "Standard access to your Google Ads account, for our team email (you stay its admin)",
  how: steps(
    "Sign in to Google Ads (ads.google.com) and open your account.",
    "Click Admin (the gear), then Access and security.",
    "Click the + button and enter our team email.",
    "Choose Standard as the access level, then click Send invitation.",
    "If we send a link request from our manager account instead, accept it on the Managers tab of the same page.",
    "No account yet? Tell us: we'll help you open one in your company's name, so you own it and its history.",
  ),
};

export const META_BUSINESS: PlaybookAccess = {
  system: "meta",
  what: "Partner access for our business to your Facebook Page, Instagram account, ad account and dataset (pixel), without full control",
  how: steps(
    "Open Meta Business Suite (business.facebook.com) and choose your business portfolio at the top left.",
    "Click Settings, then Partners (under Users).",
    "Click Add, then Give a partner access to your assets.",
    "Enter the business portfolio ID we send you.",
    "Choose your Facebook Page, Instagram account, ad account and dataset (pixel). For each, allow managing content and ads and viewing insights. We don't need full control.",
    "Click Save. Your accounts stay in your portfolio, and you can remove our access at any time.",
    "If your Page or Instagram account isn't in a business portfolio yet, tell us and we'll talk you through adding it first.",
  ),
};

export const WHATSAPP_BUSINESS: PlaybookAccess = {
  system: "whatsapp",
  what: "Partner access for our business to your WhatsApp Business account in Meta Business Suite, without full control",
  how: steps(
    "Open Meta Business Suite (business.facebook.com) and choose your business portfolio.",
    "Click Settings, then under Accounts choose WhatsApp accounts (it may be called Messaging accounts).",
    "Choose your WhatsApp account, open its Partners tab and click Assign partner.",
    "Enter the business portfolio ID we send you, allow managing message templates and campaigns (not full control), then click Assign.",
    "If you use the WhatsApp Business app on a phone and don't see an account here, tell us and we'll talk you through linking it first.",
  ),
};

export const REGISTRAR: PlaybookAccess = {
  system: "registrar",
  what: "Shared access to your domain at its registrar, for our team email, without purchases or transfers",
  how: steps(
    "Tell us where your domain is registered (for example GoDaddy, Namecheap or Hostinger). Not sure? Tell us the domain and we'll look it up.",
    "Sign in there and open the page for sharing access. On GoDaddy it's Delegate Access, then Invite to Access. On Namecheap it's Domain List, then Manage next to the domain, then Sharing & Transfer, then Share Access. On Hostinger it's Account Sharing, in your profile menu.",
    "Invite our team email. Choose access to the domain and its DNS only: no purchases and no transfers.",
    "Tell us when you've sent the invite. You stay the owner and can remove our access at any time.",
  ),
};

export const DNS: PlaybookAccess = {
  system: "dns",
  what: "Edit access to your domain's DNS records, for our team email",
  how: steps(
    "Tell us where your DNS is managed. It's usually your domain registrar; if your website uses Cloudflare, it's Cloudflare.",
    "If it's your registrar, the access from the domain registrar step covers DNS too, so there's nothing more to do.",
    "If it's Cloudflare: in the Cloudflare dashboard go to Members (under Manage Account) and click Invite members. Only a Super Administrator of your account can do this.",
    "Enter our team email, choose your domain as the scope and Domain DNS as the role, click Create policy, then Invite members.",
    "Before we change any record, we save a copy of every current record, so nothing (such as your email set-up) is lost.",
  ),
};

export const EMAIL_SETTINGS: PlaybookAccess = {
  system: "email",
  what: "No user needed: the name of your email provider, and a short screen-share if a setting must change",
  how: steps(
    "Tell us who provides your company email (for example Google Workspace, Microsoft 365, or your domain or hosting company).",
    "We check your email records in DNS before we change anything, and send you a list of what we found.",
    "If a setting must change at your email provider, we send you the exact steps, or join a short screen-share while you make the change.",
    "We never need to read anyone's email, and we don't need a user on your email system.",
  ),
};

const HOSTING_HOW = steps(
  "Tell us where your website is built or hosted (for example Wix, WordPress or a hosting company).",
  "Open its settings for the people who can work on the site. On Wix it's Settings, then Roles & Permissions, then Invite People. On WordPress it's Users, then Add New User. On Hostinger it's Account Sharing, in your profile menu.",
  "Invite our team email with an admin role. On WordPress, choose Administrator and tick Send User Notification, so we set up our own sign-in.",
  "Tell us when it's done. You can remove our access whenever you like.",
);

export const HOSTING_WEBSITE: PlaybookAccess = {
  system: "hosting",
  what: "An admin user on your current website's hosting or site builder, for our team email, to copy your pages and set up forwarding",
  how: HOSTING_HOW,
};

export const HOSTING_SEO: PlaybookAccess = {
  system: "hosting",
  what: "An admin user on your website, for our team email, to add pages and fix technical problems (not needed if we built it)",
  how: HOSTING_HOW,
};

export const HOSTING_FORMS: PlaybookAccess = {
  system: "hosting",
  what: "An admin user on your website, for our team email, to send its enquiry forms into the CRM (not needed if we built it)",
  how: HOSTING_HOW,
};

/** A user on each tool the work runs in, with the same role as the people who use it. */
export const workTools = (what: string): PlaybookAccess => ({
  system: "other",
  what,
  how: steps(
    "Tell us which tools hold this work today (for example your accounting software, a CRM, a shared sheet or a marketplace seller account).",
    "In each tool, open the settings for users or team members.",
    "Invite our team email with the same role your own staff use for this work, not an admin, unless we agree otherwise. Where a tool has a read-only role, choose that.",
    "If a tool can't add users, export the data yourself and upload it in the portal instead.",
    "Tell us when it's done. You can remove our access at any time.",
  ),
});
