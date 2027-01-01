// The AEO (answer engine optimisation) playbook, billed monthly: three
// weeks of set-up, then the work we repeat every month. The plan holds the
// set-up and the first month. Nobody controls what AI assistants say, so
// the work makes the client's facts clear, the same everywhere and easy to
// quote, and the monthly check reports what the assistants actually say.
import { BUSINESS_PROFILE, HOSTING_SEO, SEARCH_CONSOLE } from "./access.ts";
import type { Playbook } from "./types.ts";

export const AEO: Playbook = {
  service: "aeo",
  name: "AEO",
  about: "Monthly work so AI assistants such as ChatGPT, Gemini and Google's AI Overviews describe your business correctly and cite your pages: answer-style guides and FAQs, structured data, llms.txt, and the same facts everywhere. Each month we ask the assistants the same questions and report what they say. Nobody controls their answers, so we report what we find, not promises.",
  billing: "monthly",
  stages: [
    {
      name: "Set-up",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree the questions customers ask before they buy, the facts about you that must be right, and the competitors to compare with." },
        { title: "Questions to track", start: 1, days: 4, show_client: true, priority: "high", description: "The questions customers ask AI assistants about your kind of work, for you to approve. We ask the same ones every month." },
        { title: "Search Console and Bing Webmaster Tools", start: 1, days: 5, show_client: false, priority: "medium", description: "Your site added to Google's and Bing's webmaster tools, since AI assistants don't all search with Google." },
        { title: "Starting check of AI answers", start: 3, days: 5, show_client: true, priority: "high", description: "We ask ChatGPT, Gemini and Google (where it shows an AI Overview) each question, and record whether you're named, what's said about you, and which pages they cite." },
        { title: "Facts check across the web", start: 4, days: 7, show_client: true, priority: "medium", description: "Your name, address, phone, services and other facts checked on your site, Business Profile, listings and social profiles, so they match everywhere." },
        { title: "Structured data", start: 8, days: 7, show_client: true, priority: "high", description: "Structured data (schema) on your pages for your organisation, places, services, products and FAQs, so machines read your facts correctly. Tested with Google's own tools." },
        { title: "llms.txt", start: 12, days: 2, show_client: true, priority: "low", description: "A short plain-text guide to your site for AI tools, at /llms.txt. It's a new, informal convention, so we add it as a small extra, not as a promise." },
        { title: "Agree the content plan", start: 15, days: 3, show_client: true, priority: "high", description: "The answer-style guides and FAQs for the next few months, starting with the questions where you're missing or described wrongly, for you to approve." },
        { title: "Starting-point report", start: 18, days: 3, show_client: true, priority: "high", description: "What the assistants say about you before our work starts, so each month can be compared with it." },
      ],
    },
    {
      name: "Monthly work",
      colour: "green",
      items: [
        { title: "Answer-style guide", start: 21, days: 14, show_client: true, priority: "high", description: "One guide that answers a customer's question in its first lines, then sets out the facts plainly. You check every claim before it goes live." },
        { title: "FAQs on your key pages", start: 21, days: 10, show_client: true, priority: "high", description: "Clear questions and answers on your main service pages, with matching structured data." },
        { title: "Fix wrong facts at their source", start: 24, days: 14, show_client: true, priority: "medium", description: "Where an assistant gets something wrong, we find where it comes from (an old listing, a directory, an out-of-date page) and correct it there." },
        { title: "Listings on trusted directories", start: 28, days: 14, show_client: false, priority: "medium", description: "Accurate listings on industry directories and association pages, which AI answers draw on. Never paid links or made-up reviews." },
        { title: "Monthly AI answers check", start: 45, days: 3, show_client: true, priority: "high", description: "We ask ChatGPT, Gemini and Google's AI Overviews the agreed questions again and record what changed: whether you're named, what's said, and which pages are cited." },
        { title: "Monthly report", start: 48, days: 3, show_client: true, priority: "high", description: "What we did, what the assistants say now compared with the starting point, and the plan for next month." },
        { title: "Monthly review call", start: 51, days: 1, show_client: true, priority: "medium", description: "We go through the report together and agree next month's guide and FAQs." },
      ],
    },
  ],
  deliverables: [
    { title: "Questions to track", kind: "document", stage: "Set-up", item: "Questions to track" },
    { title: "Starting check of AI answers", kind: "document", stage: "Set-up", item: "Starting check of AI answers", description: "What each assistant says about you today, with the pages it cites." },
    { title: "Content plan", kind: "document", stage: "Set-up", item: "Agree the content plan" },
    { title: "Answer-style guide", kind: "copy", stage: "Monthly work", item: "Answer-style guide" },
    { title: "FAQs", kind: "copy", stage: "Monthly work", item: "FAQs on your key pages", description: "The questions and answers for your key pages, for you to check before they go live." },
  ],
  requests: [
    { title: "Questions your customers ask", details: "The questions customers ask you before they buy, by phone, email or WhatsApp. Their exact words help most.", due: 2 },
    { title: "Facts that must be right", details: "Your company's full name, the year it started, its places, services and certifications, and anything you've seen described wrongly online.", due: 3 },
    { title: "Who checks facts", details: "One person who checks the facts in each guide and FAQ before it goes live.", due: 3 },
    { title: "Your listings and profiles", details: "Every directory, marketplace and social profile where your business appears.", due: 7 },
    { title: "Proof for your claims", details: "Certificates, standards you meet, awards and published projects we may mention, with the documents that show them. We only state what can be shown.", due: 14 },
  ],
  access: [SEARCH_CONSOLE, HOSTING_SEO, BUSINESS_PROFILE],
};
