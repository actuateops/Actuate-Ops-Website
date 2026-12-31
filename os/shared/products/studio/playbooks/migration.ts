// The data clean-up and migration playbook: a safe copy first, then a
// check, a plan, the clean-up (a person decides every merge), a test move,
// and the full move with totals and history checked against the old system.
import { workTools } from "./access.ts";
import type { Playbook } from "./types.ts";

export const MIGRATION: Playbook = {
  service: "migration",
  name: "Data clean-up and migration",
  about: "Your records moved from spreadsheets or old software into a new system without losing history. A safe copy of the original comes first, then the clean-up (you decide every merge), a test move, and the full move, with totals and history checked against the old system.",
  billing: "one_time",
  stages: [
    {
      name: "Check the data",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree what moves, from where to where, the day of the final move, and who decides on merges and fixes." },
        { title: "Safe copy of the original data", start: 1, days: 2, show_client: true, priority: "critical", description: "A full copy of every source, kept unchanged, before we touch anything." },
        { title: "Data check report", start: 2, days: 6, show_client: true, priority: "high", description: "Each source's records, duplicates, odd formats and gaps, with examples, in a short report." },
      ],
    },
    {
      name: "Plan",
      colour: "purple",
      items: [
        { title: "Field mapping", start: 8, days: 4, show_client: true, priority: "high", description: "Where each old field goes in the new system, and what happens to fields with no home." },
        { title: "Rules for merging and fixing", start: 9, days: 4, show_client: true, priority: "high", description: "How we spot duplicates and fix formats. You decide every rule that changes your records." },
      ],
    },
    {
      name: "Clean",
      colour: "orange",
      items: [
        { title: "Merge duplicates", start: 13, days: 7, show_client: true, priority: "high", description: "Likely duplicates listed for your yes or no. Only the ones you approve are merged." },
        { title: "Fix formats and fill gaps", start: 13, days: 7, show_client: false, priority: "medium", description: "Dates, phone numbers, addresses and names put in one format, and gaps filled from other sources or marked." },
        { title: "Your check of the cleaned data", start: 20, days: 4, show_client: true, priority: "high", description: "You check a sample of the cleaned records before anything moves." },
      ],
    },
    {
      name: "Test move",
      colour: "teal",
      items: [
        { title: "Test move of a sample", start: 24, days: 3, show_client: true, priority: "high", description: "A sample of records moved into a test copy of the new system." },
        { title: "Totals and history checked", start: 26, days: 3, show_client: true, priority: "critical", description: "Counts, totals and a sample of records compared between the old system and the new one, line by line." },
      ],
    },
    {
      name: "Full move",
      colour: "green",
      items: [
        { title: "Old system closed to changes", start: 30, days: 1, show_client: true, priority: "critical", description: "From this day, changes go into the new system only, so nothing is lost between the two." },
        { title: "Full move", start: 30, days: 2, show_client: true, priority: "critical", description: "Every record moved into the new system." },
        { title: "Checks after the move", start: 31, days: 4, show_client: true, priority: "critical", description: "Totals and history checked against the old system with your team." },
        { title: "Sign-off and handover", start: 36, days: 3, show_client: true, priority: "high", description: "A note of what moved, what was changed and why, and where the safe copy is kept." },
      ],
    },
  ],
  deliverables: [
    { title: "Data check report", kind: "document", stage: "Check the data", item: "Data check report" },
    { title: "Field mapping and rules", kind: "document", stage: "Plan", item: "Field mapping", description: "Where every field goes, and the rules for merging and fixing, for your approval." },
    { title: "Cleaned data for your check", kind: "other", stage: "Clean", item: "Your check of the cleaned data" },
    { title: "Migration sign-off", kind: "document", stage: "Full move", item: "Sign-off and handover", description: "Your yes that totals and history match, and the note of what moved." },
  ],
  requests: [
    { title: "Who decides on merges", details: "One person who decides the merge and fix rules and approves the cleaned data.", due: 2 },
    { title: "Exports from every source", details: "A full export of each spreadsheet and system, as it is, or a user so we can export it.", due: 3 },
    { title: "Records to leave behind", details: "Old records you don't need in the new system, and how long your accountant or the law says to keep them.", due: 7 },
    { title: "The day of the final move", details: "A quiet day when nobody needs to change records for a few hours.", due: 10 },
  ],
  access: [workTools("A user on the old system and on the new one, for our team email, with read-only access to the old one where offered, to export and import the data")],
};
