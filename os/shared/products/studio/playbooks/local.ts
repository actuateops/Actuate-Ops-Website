// The local listings playbook, billed monthly: a Google Business Profile
// for each office and factory, and the same name, address and phone on
// every listing, then photos, posts, review replies and a monthly check.
// The plan holds the set-up and the first month.
import { BUSINESS_PROFILES, LISTINGS } from "./access.ts";
import type { Playbook } from "./types.ts";

export const LOCAL: Playbook = {
  service: "local",
  name: "Local listings",
  about: "Monthly care of your local listings: a Google Business Profile for each office and factory, and the same name, address and phone on IndiaMART, JustDial, ExporterIndia and every other listing. Set-up first, then photos, posts, review replies for you to approve, and a monthly check that nothing has changed.",
  billing: "monthly",
  stages: [
    {
      name: "Set-up",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We list every office and factory with its address, phone and hours, and agree who approves review replies." },
        { title: "One name, address and phone for each place", start: 1, days: 3, show_client: true, priority: "high", description: "The exact way each place's name, address and phone are written, used the same way everywhere. Small differences confuse Google and your customers." },
        { title: "Find every listing", start: 1, days: 7, show_client: false, priority: "medium", description: "Every listing of your business we can find, old and duplicate ones too, with what each one shows." },
        { title: "Business Profile for each office and factory", start: 4, days: 10, show_client: true, priority: "critical", description: "We claim or create a profile for each place, checked against Google's rules (a profile is for a staffed place customers can contact during its hours), with its categories, hours, services and description." },
        { title: "Verify new profiles", start: 7, days: 14, show_client: true, priority: "high", description: "Google asks to verify each new or changed profile, for example with a short video of the signboard and premises. We tell you exactly what's needed." },
        { title: "Photos for each place", start: 8, days: 10, show_client: true, priority: "medium", description: "Signboard, entrance, inside, the team at work and your products, for each office and factory. Your own photos, never stock images." },
        { title: "IndiaMART, JustDial and ExporterIndia made to match", start: 10, days: 10, show_client: true, priority: "high", description: "Your profiles on these sites updated to the same name, address, phone and services, with your best photos." },
        { title: "Duplicates and old listings closed", start: 14, days: 10, show_client: false, priority: "medium", description: "Duplicate and out-of-date listings merged, corrected or closed, so customers don't call an old number." },
        { title: "Agree how we reply to reviews", start: 17, days: 3, show_client: true, priority: "medium", description: "How we reply to reviews in your name, with examples, for you to approve." },
      ],
    },
    {
      name: "Monthly work",
      colour: "green",
      items: [
        { title: "Review replies", start: 21, days: 28, show_client: true, priority: "high", description: "We draft a reply to every new review on each profile. You approve each one before it's posted." },
        { title: "Profile posts and updates", start: 21, days: 28, show_client: true, priority: "medium", description: "Posts about recent work, offers and news on each Business Profile, and hours kept right on holidays." },
        { title: "New photos", start: 28, days: 10, show_client: true, priority: "low", description: "Fresh photos of recent work added to each profile and listing." },
        { title: "Monthly listings check", start: 40, days: 5, show_client: false, priority: "high", description: "Name, address, phone and hours checked on every listing. Changes suggested by the public on Google are checked, and undone when wrong." },
        { title: "Monthly report", start: 48, days: 3, show_client: true, priority: "high", description: "Calls, direction requests and website visits from each profile (Google's own figures), the reviews answered, and next month's plan." },
        { title: "Monthly review call", start: 51, days: 1, show_client: true, priority: "medium", description: "We go through the report together and agree next month's posts and photos." },
      ],
    },
  ],
  deliverables: [
    { title: "Name, address and phone for each place", kind: "document", stage: "Set-up", item: "One name, address and phone for each place" },
    { title: "Business Profile details", kind: "copy", stage: "Set-up", item: "Business Profile for each office and factory", description: "The description, services and categories for each profile, for you to check." },
    { title: "How we reply to reviews", kind: "document", stage: "Set-up", item: "Agree how we reply to reviews" },
  ],
  requests: [
    { title: "Every office and factory", details: "The address, phone, opening hours and person in charge of each office and factory, and whether customers visit it.", due: 2 },
    { title: "Who approves review replies", details: "One person who approves replies to reviews, and how fast they can usually answer us.", due: 2 },
    { title: "Your marketplace and directory accounts", details: "Your IndiaMART, JustDial, ExporterIndia and other accounts, and who at your company runs each one.", due: 5 },
    { title: "Documents for new profiles", details: "Google may ask for proof of address for a new profile, such as a utility bill or registration for that place. We'll tell you if it does.", due: 7 },
    { title: "Photos of each place", details: "Photos of the signboard, entrance, inside and the team at work for each office and factory, or a time we can come and take them.", due: 10 },
  ],
  access: [BUSINESS_PROFILES, LISTINGS],
};
