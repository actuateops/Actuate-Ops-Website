// The content and copywriting playbook, billed monthly: a voice guide and a
// plan first, then the month's writing, each piece edited and fact-checked
// before the client approves it. The plan holds the set-up and the first
// month.
import { HOSTING_CONTENT, META_CONTENT } from "./access.ts";
import type { Playbook } from "./types.ts";

export const CONTENT: Playbook = {
  service: "content",
  name: "Content and copywriting",
  about: "Monthly writing in your voice: website pages, guides, social posts and a newsletter, planned around what your customers ask. A short voice guide and a plan come first; then each month's pieces are edited and fact-checked before you approve them.",
  billing: "monthly",
  stages: [
    {
      name: "Set-up",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree what the writing is for, who reads it, who approves it, and the facts we may and mayn't use." },
        { title: "Read what you have", start: 1, days: 4, show_client: false, priority: "medium", description: "Your website, brochures, proposals and past posts, so we learn how you talk about your work." },
        { title: "Interviews with your team", start: 3, days: 5, show_client: true, priority: "high", description: "Short calls with the people who know the work best, for the facts and stories only they have." },
        { title: "Voice guide", start: 6, days: 5, show_client: true, priority: "high", description: "A short guide to how you sound: words you use and avoid, tone, and examples, for you to approve." },
        { title: "Content plan", start: 10, days: 4, show_client: true, priority: "high", description: "The pages, guides and posts for the coming months, each tied to a real customer question, for you to approve." },
      ],
    },
    {
      name: "Monthly writing",
      colour: "green",
      items: [
        { title: "Website pages written or rewritten", start: 14, days: 14, show_client: true, priority: "high", description: "The month's pages from the plan, written in your voice." },
        { title: "A guide", start: 16, days: 14, show_client: true, priority: "medium", description: "One guide that answers a question your customers often ask." },
        { title: "Social posts", start: 14, days: 21, show_client: true, priority: "medium", description: "The month's posts, written for each channel, for you to approve before they're scheduled." },
        { title: "Edit and fact check", start: 26, days: 8, show_client: false, priority: "high", description: "Every piece edited, and its facts checked against what you've told us, before it reaches you." },
        { title: "Newsletter", start: 30, days: 5, show_client: true, priority: "medium", description: "One email to your customer list with your news and something useful to read." },
        { title: "Publish what you approved", start: 35, days: 7, show_client: true, priority: "medium", description: "Approved pages and guides published on your site, and posts scheduled." },
      ],
    },
    {
      name: "Report",
      colour: "purple",
      items: [
        { title: "Monthly report", start: 45, days: 3, show_client: true, priority: "high", description: "What we wrote and published, how it was read where the figures exist, and next month's plan." },
        { title: "Monthly review call", start: 48, days: 1, show_client: true, priority: "medium", description: "We go through the report together and agree next month's pieces." },
      ],
    },
  ],
  deliverables: [
    { title: "Voice guide", kind: "document", stage: "Set-up", item: "Voice guide" },
    { title: "Content plan", kind: "document", stage: "Set-up", item: "Content plan" },
    { title: "Website pages", kind: "copy", stage: "Monthly writing", item: "Website pages written or rewritten", description: "The wording for each page, for you to check before it goes live." },
    { title: "Guide", kind: "copy", stage: "Monthly writing", item: "A guide" },
    { title: "Social posts", kind: "copy", stage: "Monthly writing", item: "Social posts" },
    { title: "Newsletter", kind: "copy", stage: "Monthly writing", item: "Newsletter" },
  ],
  requests: [
    { title: "Who approves the writing", details: "One person who checks facts and approves each piece, and how they'd like us to reach them.", due: 2 },
    { title: "Brochures, proposals and past posts", details: "Anything you've written about your work before, as it is.", due: 3 },
    { title: "People we may interview", details: "The people who know the work best, and when they're free for a short call.", due: 4 },
    { title: "What we may and mayn't mention", details: "Client names, projects and figures we may mention, and anything we must never mention.", due: 7 },
    { title: "Photos for posts and pages", details: "Recent photos we may use, and whether anyone shown must give permission.", due: 10 },
  ],
  access: [HOSTING_CONTENT, META_CONTENT],
};
