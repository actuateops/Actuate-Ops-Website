// The SEO playbook, billed monthly: three weeks of set-up, then the work we
// repeat every month. The plan holds the set-up and the first month.
import { ANALYTICS, BUSINESS_PROFILE, HOSTING_SEO, SEARCH_CONSOLE } from "./access.ts";
import type { Playbook } from "./types.ts";

export const SEO: Playbook = {
  service: "seo",
  name: "SEO",
  about: "Monthly search work so people find you on Google and in AI answers. Three weeks of set-up, then new pages, a guide, listings, technical checks and a report every month. Search results move slowly, over months.",
  billing: "monthly",
  stages: [
    {
      name: "Set-up",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree your goals, the searches that matter most, the areas you serve and the competitors to watch." },
        { title: "Search Console set-up", start: 1, days: 4, show_client: true, priority: "high", description: "We get access, check your site is verified, and record where you stand today." },
        { title: "Analytics check", start: 1, days: 5, show_client: true, priority: "medium", description: "We check Google Analytics records visits and enquiries correctly, and fix what's missing." },
        { title: "Site audit", start: 2, days: 9, show_client: true, priority: "high", description: "Speed, pages Google can't read, broken links, duplicate pages, titles and descriptions. You get a short list of what we'll fix, in order." },
        { title: "Business Profile check", start: 5, days: 5, show_client: true, priority: "high", description: "Your Google Business Profile's name, categories, hours, services and photos checked and brought up to date." },
        { title: "Listings check", start: 8, days: 6, show_client: false, priority: "medium", description: "Name, address and phone checked on the main directories, so they match everywhere." },
        { title: "Agree the target searches and plan", start: 14, days: 3, show_client: true, priority: "high", description: "The searches we'll track every month, and the pages and guides planned for the next few months, for you to approve." },
        { title: "Starting-point report", start: 17, days: 4, show_client: true, priority: "high", description: "Where you stand before our work starts, so each month can be compared with it." },
      ],
    },
    {
      name: "Monthly work",
      colour: "green",
      items: [
        { title: "New pages", start: 21, days: 21, show_client: true, priority: "high", description: "New pages from your recent work and services, written to answer what people search for. You check each one before it goes live." },
        { title: "A guide", start: 24, days: 14, show_client: true, priority: "medium", description: "One guide that answers a question your customers often ask." },
        { title: "Business Profile updates", start: 21, days: 28, show_client: true, priority: "medium", description: "Posts, new photos and replies to reviews on your Google Business Profile." },
        { title: "Listings kept consistent", start: 28, days: 7, show_client: false, priority: "low", description: "New or changed listings checked so your details match everywhere." },
        { title: "Technical checks", start: 35, days: 5, show_client: false, priority: "medium", description: "Speed, broken links and errors in Search Console, fixed as they appear." },
        { title: "Monthly report", start: 48, days: 3, show_client: true, priority: "high", description: "What we did, what changed in search, and the plan for next month." },
        { title: "Monthly review call", start: 51, days: 1, show_client: true, priority: "medium", description: "We go through the report together and agree next month's pages and guide." },
      ],
    },
  ],
  deliverables: [
    { title: "Site audit", kind: "document", stage: "Set-up", item: "Site audit" },
    { title: "Target searches and plan", kind: "document", stage: "Set-up", item: "Agree the target searches and plan" },
    { title: "New pages", kind: "copy", stage: "Monthly work", item: "New pages", description: "The wording for each new page, for you to check before it goes live." },
    { title: "Guide", kind: "copy", stage: "Monthly work", item: "A guide" },
  ],
  requests: [
    { title: "Your goals and main services", details: "What you most want more of (calls, enquiries or visits), your main services, and the areas you serve.", due: 2 },
    { title: "Who checks facts", details: "One person who checks the facts on new pages before they go live.", due: 3 },
    { title: "Competitors to watch", details: "The businesses you compete with most, and any you admire online.", due: 3 },
    { title: "Your other listings", details: "Directories and marketplaces where your business is listed, with the name and phone shown on each.", due: 7 },
    { title: "Photos and details of recent work", details: "Photos and a few lines on recent jobs, for new pages, and whether we may name each client.", due: 14 },
  ],
  access: [SEARCH_CONSOLE, ANALYTICS, BUSINESS_PROFILE, HOSTING_SEO],
};
