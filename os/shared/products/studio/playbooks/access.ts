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
  what: "The name of your email provider, and a short screen-share if a setting must change. No user needed",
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

// ---------- Added in task 27, for the full service list ----------
// The menu names below weren't checked against the products' help pages
// tonight (docs/studio/log/task-27.md): check them before a client sees them.

export const HOSTING_CARE: PlaybookAccess = {
  system: "hosting",
  what: "An admin user on your website's hosting or site builder, for our team email, to look after updates, monitoring and backups",
  how: HOSTING_HOW,
};
export const HOSTING_SECURITY: PlaybookAccess = {
  system: "hosting",
  what: "An admin user on your website's hosting or site builder, for our team email, to set up backups, apply security updates and review its users",
  how: HOSTING_HOW,
};
export const HOSTING_SUPPORT: PlaybookAccess = {
  system: "hosting",
  what: "An admin user on the website or app we support, for our team email (not needed if we built it or already look after it)",
  how: HOSTING_HOW,
};
export const HOSTING_CONTENT: PlaybookAccess = {
  system: "hosting",
  what: "An editor user on your website, for our team email, to publish the pages and posts you approve (not needed if we built it)",
  how: steps(
    "Tell us where your website is built or hosted (for example Wix, WordPress or a hosting company).",
    "Open its settings for the people who can work on the site. On Wix it's Settings, then Roles & Permissions, then Invite People. On WordPress it's Users, then Add New User.",
    "Invite our team email with a role that can publish pages and posts. On WordPress, choose Editor and tick Send User Notification, so we set up our own sign-in.",
    "Tell us when it's done. You can remove our access whenever you like.",
  ),
};
export const ANALYTICS_VIEW: PlaybookAccess = {
  system: "analytics",
  what: "Viewer role on your website's Google Analytics property, for our team email",
  how: steps(
    "Open Google Analytics (analytics.google.com) and choose your website's property.",
    "Click Admin (the gear at the bottom left).",
    "Under Property, click Access management.",
    "Click + at the top right, then Add users, and enter our team email.",
    "Choose the Viewer role, then click Add.",
  ),
};
export const META_CONTENT: PlaybookAccess = {
  system: "meta",
  what: "Partner access for our business to your Facebook Page and Instagram account, to schedule the posts you approve, without full control",
  how: steps(
    "Open Meta Business Suite (business.facebook.com) and choose your business portfolio at the top left.",
    "Click Settings, then Partners (under Users).",
    "Click Add, then Give a partner access to your assets.",
    "Enter the business portfolio ID we send you.",
    "Choose your Facebook Page and Instagram account, and allow managing content and viewing insights. We don't need full control or your ad account.",
    "Click Save. You can remove our access at any time.",
  ),
};
export const BUSINESS_PROFILES: PlaybookAccess = {
  system: "gbp",
  what: "Manager access to the Business Profile of each office and factory, for our team email (you stay the owner)",
  how: steps(
    "Sign in to the Google account that manages your business, then open business.google.com to see every profile you manage.",
    "Open the first profile, click More (the three dots), then Business Profile settings, then People and access.",
    "Click Add and enter our team email.",
    "Under Access, choose Manager, then click Invite.",
    "Do the same for each office and factory. If a place has no profile yet, tell us: we'll create it and add you as its owner.",
  ),
};
export const LISTINGS: PlaybookAccess = {
  system: "other",
  what: "A user on your IndiaMART, JustDial and ExporterIndia accounts, for our team email, to keep your name, address, phone and photos the same everywhere",
  how: steps(
    "Tell us which of these sites, and which other directories, list your business, and who at your company runs each account.",
    "In each account, open the settings for users or team members, and invite our team email with a role that can edit the business profile.",
    "If a site can't add a user, we send you the exact changes to make, or join a short screen-share while you make them.",
    "We never need you to share how you sign in. You can remove our access at any time.",
  ),
};
export const APP_STORE: PlaybookAccess = {
  system: "other",
  what: "The App Manager role in your company's App Store Connect account, for our team email (you stay its Account Holder)",
  how: steps(
    "Your company needs its own Apple Developer Program membership, in the company's name. Not enrolled yet? Tell us and we'll talk you through it. Apple checks the company first (it asks for a D-U-N-S number), so start early.",
    "Sign in to App Store Connect (appstoreconnect.apple.com) and click Users and Access.",
    "Click the add button (+), enter our team email and choose the App Manager role.",
    "Click Invite. You stay the Account Holder and can remove us at any time.",
  ),
};
export const PLAY_CONSOLE: PlaybookAccess = {
  system: "other",
  what: "A user on your company's Google Play Console, for our team email, who can manage your app's releases and store listing (you stay its owner)",
  how: steps(
    "Your company needs its own Google Play developer account, in the company's name. Not set up yet? Tell us and we'll talk you through it. Google checks the company first, so start early.",
    "Sign in to Google Play Console (play.google.com/console) and click Users and permissions.",
    "Click Invite new users and enter our team email.",
    "Under App permissions, add your app and allow managing releases and the store listing. We don't need admin rights on the whole account.",
    "Click Invite user. You can remove our access at any time.",
  ),
};
export const PAYMENTS: PlaybookAccess = {
  system: "other",
  what: "A team member on your payment provider's dashboard, for our team email, with a developer or view-only role (not an owner, and no payout rights)",
  how: steps(
    "Open a payment account in your company's name with the provider we agree (for example Razorpay, Cashfree or Stripe). The provider checks your company's documents first, so start early.",
    "In its dashboard, open the settings for the team or users.",
    "Invite our team email with the developer role, or view-only if there's no developer role.",
    "Where the store needs a key from your account, you create it on a short screen-share with us and paste it into the store's settings yourself. Never send it by message or email.",
    "Payouts go only to your bank account, and you can remove our access at any time.",
  ),
};
export const CRM_ADMIN: PlaybookAccess = {
  system: "other",
  what: "An admin user on your CRM, for our team email, to set up the incoming connections (you stay the owner)",
  how: steps(
    "Tell us which CRM you use. If it's one we set up for you, there's nothing to do.",
    "In the CRM, open the settings for users or team members.",
    "Invite our team email with an admin role: setting up connections needs one. We'll ask you to lower it to your staff's role once the connections are live.",
    "Tell us when it's done. You can remove our access at any time.",
  ),
};
export const LEAD_FEEDS: PlaybookAccess = {
  system: "other",
  what: "The lead feed from your IndiaMART and ExporterIndia seller accounts to your CRM, set up with you on a short screen-share, without our team email needing a sign-in of its own",
  how: steps(
    "Tell us which marketplaces send you enquiries, and who at your company runs each seller account.",
    "We book a short screen-share with that person. You sign in to the seller account yourself and open the part that connects leads to a CRM.",
    "Where it needs a key, you create it and paste it into the connection's settings yourself while we guide you. Never send it by message or email.",
    "Where a site has no connection for CRMs, we agree a daily export instead, which your team uploads in the portal.",
  ),
};
export const WHATSAPP_CRM: PlaybookAccess = {
  system: "whatsapp",
  what: "Partner access for our business to your WhatsApp Business account, to connect its chats to your CRM, without full control",
  how: steps(
    "Open Meta Business Suite (business.facebook.com) and choose your business portfolio.",
    "Click Settings, then under Accounts choose WhatsApp accounts (it may be called Messaging accounts).",
    "Choose your WhatsApp account, open its Partners tab and click Assign partner.",
    "Enter the business portfolio ID we send you, allow managing messages (not full control), then click Assign.",
    "If your number is on the WhatsApp Business app on a phone, tell us first: connecting it to a CRM changes how the number works, and we'll explain the choices before anything changes, so no chats are lost.",
  ),
};
export const CALL_TRACKING: PlaybookAccess = {
  system: "other",
  what: "A user on your call-tracking or business phone service, for our team email, with a reports or developer role",
  how: steps(
    "Tell us which service gives you your tracked or business phone numbers.",
    "In its dashboard, open the settings for users or team members.",
    "Invite our team email with a reports or developer role, enough to send call details to your CRM. We don't need billing or admin rights.",
    "Tell us when it's done. You can remove our access at any time.",
  ),
};
