// The digital marketing playbook, billed monthly: set-up, a campaign plan,
// launch, then optimising and reporting, which repeat every month. The
// plan holds the set-up and the first month. Ad spend is paid by the
// client to the platforms directly, from accounts in the client's name.
import { ANALYTICS, GOOGLE_ADS, META_BUSINESS, WHATSAPP_BUSINESS } from "./access.ts";
import type { Playbook } from "./types.ts";

export const MARKETING: Playbook = {
  service: "marketing",
  name: "Digital marketing",
  about: "Monthly paid campaigns on Meta (Facebook and Instagram, including ads that open a WhatsApp chat) and Google Ads. Set-up and a campaign plan first, then launch, then weekly optimising and a monthly report. Ad spend is paid to the platforms directly, from accounts in your name.",
  billing: "monthly",
  stages: [
    {
      name: "Set-up",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree the goal (calls, enquiries or sales), the areas to reach, who approves ads, and what you're comfortable spending." },
        { title: "Accounts check", start: 1, days: 4, show_client: true, priority: "high", description: "We check your Meta Business portfolio, Google Ads and Google Analytics are in your company's name, and get access." },
        { title: "Review past campaigns", start: 1, days: 4, show_client: false, priority: "medium", description: "What has and hasn't worked before, so we build on it." },
        { title: "Tracking set-up", start: 3, days: 6, show_client: true, priority: "high", description: "Enquiries, calls and WhatsApp clicks from ads are recorded in Analytics and in the ad platforms, and tested." },
        { title: "Audiences", start: 5, days: 4, show_client: false, priority: "medium", description: "Who we'll reach: areas, interests and past website visitors." },
      ],
    },
    {
      name: "Campaign plan",
      colour: "purple",
      items: [
        { title: "Campaign plan", start: 9, days: 4, show_client: true, priority: "high", description: "Channels, audiences, offers, how the budget is split, and what we'll measure, for you to approve." },
        { title: "Ad wording and visuals", start: 12, days: 4, show_client: true, priority: "high", description: "The first ads in each format, for your approval." },
        { title: "Landing pages check", start: 12, days: 3, show_client: false, priority: "medium", description: "Each ad leads to a page that answers it, with a clear way to get in touch." },
        { title: "Your approval of the plan and ads", start: 16, days: 2, show_client: true, priority: "high", description: "Nothing goes live until you approve the plan and the ads." },
      ],
    },
    {
      name: "Launch",
      colour: "orange",
      items: [
        { title: "Campaigns live", start: 18, days: 1, show_client: true, priority: "critical", description: "Campaigns switched on, with spending limits set." },
        { title: "First-week checks", start: 18, days: 7, show_client: false, priority: "high", description: "Daily checks on spend, ad approvals, tracking and the first enquiries." },
      ],
    },
    {
      name: "Optimise",
      colour: "teal",
      items: [
        { title: "Weekly optimising", start: 25, days: 21, show_client: false, priority: "high", description: "Pause what doesn't work, move budget to what does, and test new wording and images." },
        { title: "Search terms and audiences clean-up", start: 30, days: 5, show_client: false, priority: "medium", description: "Searches and audiences that waste money are excluded." },
        { title: "New ads to test", start: 32, days: 7, show_client: true, priority: "medium", description: "Fresh wording and visuals to test against the best ads so far, sent to you for approval." },
      ],
    },
    {
      name: "Report",
      colour: "green",
      items: [
        { title: "Monthly report", start: 48, days: 3, show_client: true, priority: "high", description: "Spend, enquiries and cost per enquiry for each channel, from the platforms' own figures, and what we'll change next month." },
        { title: "Monthly review call", start: 51, days: 1, show_client: true, priority: "medium", description: "We go through the report together and agree next month's plan." },
      ],
    },
  ],
  deliverables: [
    { title: "Campaign plan", kind: "document", stage: "Campaign plan", item: "Campaign plan" },
    { title: "Ad wording and visuals", kind: "design", stage: "Campaign plan", item: "Ad wording and visuals" },
    { title: "New test ads", kind: "design", stage: "Optimise", item: "New ads to test" },
  ],
  requests: [
    { title: "Goals and budget", details: "What you want from ads, what you're comfortable spending each month (paid to the platforms directly), and any offers we can promote.", due: 2 },
    { title: "Who approves ads", details: "One person who approves ad wording and images.", due: 2 },
    { title: "A phone number for ad enquiries", details: "A number your team answers quickly. A separate number for ads lets us count the calls they bring.", due: 5 },
    { title: "Photos and videos", details: "Recent photos and short videos we may use in ads, and whether anyone shown must give permission.", due: 7 },
  ],
  access: [META_BUSINESS, GOOGLE_ADS, WHATSAPP_BUSINESS, ANALYTICS],
};
