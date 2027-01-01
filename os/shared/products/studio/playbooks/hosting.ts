// The hosting and care playbook, billed monthly: set up or take over the
// hosting, then updates, monitoring, small changes and a monthly note. The
// plan holds the set-up and the first month.
import { DNS, EMAIL_SETTINGS, HOSTING_CARE, REGISTRAR } from "./access.ts";
import type { Playbook } from "./types.ts";

export const HOSTING: Playbook = {
  service: "hosting",
  name: "Hosting and care",
  about: "Monthly hosting and care for your website or app: we set up or take over the hosting, then apply and test updates, watch for downtime and slow pages, make small changes and fixes, and send a short note each month on what we did.",
  billing: "monthly",
  stages: [
    {
      name: "Set-up",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree what we look after, how to ask for changes, and the best times for updates." },
        { title: "Take stock", start: 1, days: 4, show_client: true, priority: "high", description: "A list of the site's software, add-ons, accounts and who has access, with anything out of date." },
        { title: "Hosting set up or taken over", start: 4, days: 7, show_client: true, priority: "critical", description: "Your site moved to managed hosting, or the current hosting taken over. A move happens at a quiet time, and the old copy is kept until all is well." },
        { title: "Daily backups", start: 5, days: 3, show_client: true, priority: "high", description: "Daily backups, kept in a separate place from the site." },
        { title: "Monitoring for downtime and slow pages", start: 8, days: 3, show_client: true, priority: "high", description: "We're alerted at once if the site goes down or slows, and look into it." },
        { title: "Renewal dates checked", start: 8, days: 3, show_client: false, priority: "medium", description: "The domain's and the security certificate's renewal dates checked, so nothing lapses." },
        { title: "First updates", start: 11, days: 4, show_client: false, priority: "high", description: "Everything out of date updated on a copy first, checked, then on the live site." },
      ],
    },
    {
      name: "Monthly care",
      colour: "green",
      items: [
        { title: "Monitoring and fixes", start: 15, days: 28, show_client: false, priority: "high", description: "Downtime and slow pages looked into as they happen, with each fix noted." },
        { title: "Small content changes", start: 15, days: 28, show_client: true, priority: "medium", description: "Small changes to words, pictures and pages that you send us." },
        { title: "Software updates applied and tested", start: 21, days: 7, show_client: false, priority: "high", description: "Updates tried on a copy first, then applied to the live site and checked." },
        { title: "Monthly note", start: 45, days: 2, show_client: true, priority: "high", description: "A short note on what we updated, fixed and changed, and anything coming up." },
      ],
    },
  ],
  deliverables: [{ title: "Hosting plan", kind: "document", stage: "Set-up", item: "Hosting set up or taken over", description: "How and when your hosting is set up or moved, for your approval before anything changes." }],
  requests: [
    { title: "Who asks for changes", details: "The people at your company who may ask us for changes, and how they'll reach us.", due: 2 },
    { title: "Where the site is today", details: "Where your site is hosted and your domain registered, and who set them up.", due: 2 },
    { title: "A quiet time for updates", details: "The days and times when a short pause on the site would matter least.", due: 5 },
  ],
  access: [HOSTING_CARE, REGISTRAR, DNS, EMAIL_SETTINGS],
};
