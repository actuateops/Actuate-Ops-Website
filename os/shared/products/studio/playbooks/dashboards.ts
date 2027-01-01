// The dashboards and reports playbook: agree the questions and what each
// number means, connect the systems read-only, build the dashboard, check
// every number against the client's own reports, then launch with
// scheduled summaries.
import { ANALYTICS_VIEW, workTools } from "./access.ts";
import type { Playbook } from "./types.ts";

export const DASHBOARDS: Playbook = {
  service: "dashboards",
  name: "Dashboards and reports",
  about: "One screen with the numbers you run on (sales, stock, cash and customers), pulled read-only from your own systems and updated every day, plus summaries by email or WhatsApp. Every number has a plain definition, and is checked against your own reports before launch.",
  billing: "one_time",
  stages: [
    {
      name: "Questions",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree the decisions the dashboard should help with, who uses it, and how often." },
        { title: "Questions your numbers should answer", start: 1, days: 4, show_client: true, priority: "high", description: "The questions, in your words, for you to check." },
        { title: "Definitions of every number", start: 4, days: 4, show_client: true, priority: "high", description: "What each number means and how it's worked out, in plain words, for you to approve. For example, whether sales include tax." },
        { title: "Agree the first dashboard", start: 8, days: 2, show_client: true, priority: "high", description: "The screens and numbers in the first version, for you to approve." },
      ],
    },
    {
      name: "Data sources",
      colour: "purple",
      items: [
        { title: "Systems that hold the numbers", start: 3, days: 4, show_client: true, priority: "medium", description: "Each system, sheet and file the numbers come from, and who looks after it." },
        { title: "Read-only connections", start: 7, days: 8, show_client: true, priority: "high", description: "Read-only connections to each system, so the dashboard never changes your records." },
        { title: "Data quality check", start: 10, days: 5, show_client: false, priority: "medium", description: "Gaps, duplicates and odd values found early, with a note on each for you." },
      ],
    },
    {
      name: "Build",
      colour: "orange",
      items: [
        { title: "Join the data", start: 15, days: 6, show_client: false, priority: "high", description: "The numbers joined across systems, with the agreed definitions." },
        { title: "Dashboard for phone and desktop", start: 18, days: 10, show_client: true, priority: "high", description: "The agreed screens, readable on a phone and a laptop." },
        { title: "Daily updates", start: 24, days: 4, show_client: true, priority: "high", description: "The dashboard refreshes from your systems every day, with an alert to us if an update fails." },
      ],
    },
    {
      name: "Check",
      colour: "teal",
      items: [
        { title: "Numbers checked against your reports", start: 28, days: 5, show_client: true, priority: "critical", description: "Each number compared with your own reports for past months. Any difference is explained before launch." },
        { title: "Your review", start: 32, days: 4, show_client: true, priority: "high", description: "You use the dashboard for a few days and list anything to change." },
      ],
    },
    {
      name: "Launch",
      colour: "green",
      items: [
        { title: "Scheduled summaries", start: 36, days: 4, show_client: true, priority: "medium", description: "A summary by email or WhatsApp to the people and on the days you choose." },
        { title: "Training", start: 38, days: 1, show_client: true, priority: "medium", description: "How to read each screen, and what to do when a number looks wrong." },
        { title: "Handover", start: 39, days: 3, show_client: true, priority: "medium", description: "The definitions, where each number comes from, and how to ask for changes." },
        { title: "One-month review", start: 66, days: 1, show_client: true, priority: "medium", description: "We look at a month of use together: what's read, what isn't, and what to change." },
      ],
    },
  ],
  deliverables: [
    { title: "Questions and definitions", kind: "document", stage: "Questions", item: "Definitions of every number" },
    { title: "First dashboard plan", kind: "document", stage: "Questions", item: "Agree the first dashboard" },
    { title: "Dashboard", kind: "other", stage: "Build", item: "Dashboard for phone and desktop", description: "The working dashboard on a private link, for you to try." },
    { title: "Number checks", kind: "document", stage: "Check", item: "Numbers checked against your reports", description: "Each number compared with your own reports, with every difference explained." },
  ],
  requests: [
    { title: "Who owns the numbers", details: "One person who approves the definitions and checks the numbers.", due: 2 },
    { title: "Your current reports", details: "The reports and sheets you use today, with a few past months, so we can check our numbers against them.", due: 3 },
    { title: "Your systems and who runs them", details: "Every system, sheet and file the numbers live in, and who at your company looks after each.", due: 4 },
    { title: "Who gets the summaries", details: "Who should get a summary, how (email or WhatsApp), and how often.", due: 21 },
  ],
  access: [workTools("Read-only users on the systems that hold your numbers (for example your accounting software, CRM, store or sheets), for our team email"), ANALYTICS_VIEW],
};
