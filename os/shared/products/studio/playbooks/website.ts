// The website playbook: a new site from kick-off to a month of aftercare,
// in the phases our proposals use (kick-off, content check, build, launch).
import { DNS, EMAIL_SETTINGS, HOSTING_WEBSITE, REGISTRAR, SEARCH_CONSOLE } from "./access.ts";
import type { Playbook } from "./types.ts";

export const WEBSITE: Playbook = {
  service: "website",
  name: "Website",
  about: "A new website, from kick-off to a month of aftercare. Launch is planned for the fifth week, if wording and photos come back on time.",
  billing: "one_time",
  stages: [
    {
      name: "Kick-off",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree the pages, the site's main goal, who approves the wording, and the dates in this plan." },
        { title: "Collect logo, photos and brand files", start: 1, days: 4, show_client: true, priority: "high", description: "Everything you send goes into your files library in the portal." },
        { title: "List the current site's pages", start: 1, days: 3, show_client: false, priority: "medium", description: "Every old address gets a new page to forward to, so search rankings and bookmarks survive the launch." },
        { title: "Set up Search Console on the current site", start: 1, days: 3, show_client: true, priority: "medium", description: "Search Console is Google's free tool that shows how your site appears in search. We record where you stand before anything changes." },
        { title: "Agree the site map and page list", start: 3, days: 2, show_client: true, priority: "high", description: "The list of pages and what each one is for, for you to confirm." },
      ],
    },
    {
      name: "Content check",
      colour: "purple",
      items: [
        { title: "Draft page wording", start: 4, days: 6, show_client: true, priority: "high", description: "We draft the wording for every page from what you've told us, and mark anything we need you to check." },
        { title: "Missing photos and project details", start: 6, days: 7, show_client: true, priority: "medium", description: "Anything still missing after kick-off, such as photos of recent work and a line on each." },
        { title: "Permission for client names, logos and reviews", start: 6, days: 7, show_client: true, priority: "high", description: "We show a client's name, logo or review only with your yes." },
        { title: "Your review of the wording", start: 10, days: 4, show_client: true, priority: "high", description: "You check facts, names and numbers, and mark what to change." },
      ],
    },
    {
      name: "Design",
      colour: "pink",
      items: [
        { title: "Home page design", start: 5, days: 5, show_client: true, priority: "high", description: "The look of the home page on a phone and on a laptop, sent to you for approval." },
        { title: "Inner page designs", start: 10, days: 4, show_client: true, priority: "medium", description: "The main kinds of page, such as a service page and the contact page, in the approved style." },
        { title: "Changes from your feedback", start: 12, days: 3, show_client: true, priority: "medium", description: "We make the changes you asked for and send the designs again." },
        { title: "Design approval", start: 15, days: 2, show_client: true, priority: "high", description: "You approve the designs, so the build can start." },
      ],
    },
    {
      name: "Build and test",
      colour: "orange",
      items: [
        { title: "Build the pages", start: 17, days: 8, show_client: true, priority: "high", description: "Every page built with the approved design and wording." },
        { title: "Contact form and enquiry emails", start: 21, days: 3, show_client: true, priority: "high", description: "Each enquiry from the form reaches your inbox. We send test enquiries to check." },
        { title: "Search basics on every page", start: 22, days: 3, show_client: false, priority: "medium", description: "Titles, descriptions, headings, image descriptions, and business details in the format search engines read." },
        { title: "Forwarding from old addresses", start: 24, days: 2, show_client: false, priority: "high", description: "Every old page address forwards to its new page." },
        { title: "Test on phones and laptops", start: 25, days: 3, show_client: true, priority: "high", description: "Every page checked on common phones and browsers for speed, broken links and accessibility." },
        { title: "Preview for your review", start: 27, days: 4, show_client: true, priority: "high", description: "You click through the finished site on a private preview link and list anything to fix." },
      ],
    },
    {
      name: "Launch",
      colour: "green",
      items: [
        { title: "Final sign-off", start: 31, days: 1, show_client: true, priority: "critical", description: "You approve the finished site for launch." },
        { title: "Record email settings before the switch", start: 31, days: 1, show_client: false, priority: "critical", description: "Copy every DNS record, especially the email ones, before changing anything, so email keeps working." },
        { title: "Switch the domain to the new site", start: 32, days: 1, show_client: true, priority: "critical", description: "The new site goes live at your address. We keep a copy of the old site as a fallback." },
        { title: "Submit the new site to Google", start: 32, days: 1, show_client: false, priority: "high", description: "Submit the sitemap in Search Console and check it for errors." },
        { title: "Launch-day checks", start: 32, days: 2, show_client: false, priority: "high", description: "Forms, forwarding, HTTPS and email checked on the live site." },
      ],
    },
    {
      name: "Aftercare",
      colour: "teal",
      items: [
        { title: "Fix anything found after launch", start: 34, days: 14, show_client: true, priority: "medium", description: "Small fixes to anything that isn't working as agreed." },
        { title: "Training on changes after launch", start: 36, days: 1, show_client: true, priority: "medium", description: "A short session on how to ask for changes, and how to make small ones yourself if your site has an editor." },
        { title: "Search Console check", start: 41, days: 2, show_client: false, priority: "medium", description: "Check Google is picking up the new pages and old addresses forward without errors." },
        { title: "Handover: files, accounts and how-to", start: 46, days: 3, show_client: true, priority: "high", description: "Your site's files, a list of every account and who has access, and how to ask for changes." },
        { title: "One-month review", start: 60, days: 2, show_client: true, priority: "medium", description: "We look at the first month together: what the visitor statistics show, enquiries from the site, and what to improve." },
      ],
    },
  ],
  deliverables: [
    { title: "Site map and page list", kind: "document", stage: "Kick-off", item: "Agree the site map and page list" },
    { title: "Page wording", kind: "copy", stage: "Content check", item: "Draft page wording", description: "The wording for every page, for you to check facts and approve." },
    { title: "Home page design", kind: "design", stage: "Design", item: "Home page design" },
    { title: "Inner page designs", kind: "design", stage: "Design", item: "Inner page designs" },
    { title: "Final site sign-off", kind: "other", stage: "Launch", item: "Final sign-off", description: "The finished site on its preview link, approved for launch." },
    { title: "Handover pack", kind: "document", stage: "Aftercare", item: "Handover: files, accounts and how-to" },
  ],
  requests: [
    { title: "Who approves the wording", details: "The name of the one person who checks facts and approves the wording, and how they'd like us to reach them.", due: 2 },
    { title: "Logo files", details: "Your logo in the best format you have (SVG, AI, EPS, PDF or a large PNG), and any brand colours and fonts you use.", due: 3 },
    { title: "Business details for the site", details: "Your company's full name, address, phone, email, opening hours and social media links, as they should appear on the site.", due: 5 },
    { title: "Photos of recent work", details: "Your best recent photos, as large as you have them, with a line on each: what it shows and where. Tell us if a client mustn't be named.", due: 7 },
    { title: "Domain and email details", details: "Where your domain is registered, who provides your email, and who at your company looks after them. We check these before launch so your email keeps working.", due: 7 },
    { title: "Client names and reviews we may show", details: "Which client names, logos and reviews we may show on the site. We show none without your yes.", due: 10 },
  ],
  access: [SEARCH_CONSOLE, REGISTRAR, DNS, EMAIL_SETTINGS, HOSTING_WEBSITE],
};
