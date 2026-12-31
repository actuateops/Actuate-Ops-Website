// A short generic playbook for work that fits no other service: plan, do
// the work with one round of feedback built into the dates, hand over.
import type { Playbook } from "./types.ts";

export const OTHER: Playbook = {
  service: "other",
  name: "Other project",
  about: "A short plan for work that fits no other service: agree the scope, do the work, take your feedback, and hand over. Edit it to fit the job.",
  billing: "one_time",
  stages: [
    {
      name: "Plan",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree what's needed, what a good result looks like, and the dates." },
        { title: "Agree the scope and plan", start: 1, days: 3, show_client: true, priority: "high", description: "What we'll deliver and when, for you to confirm." },
      ],
    },
    {
      name: "Do the work",
      colour: "orange",
      items: [
        { title: "First version", start: 4, days: 7, show_client: true, priority: "high", description: "We do the work and send you the first version." },
        { title: "Your feedback", start: 11, days: 3, show_client: true, priority: "high", description: "You tell us what to change." },
        { title: "Changes from your feedback", start: 14, days: 3, show_client: true, priority: "medium", description: "We make the changes and send the work again." },
      ],
    },
    {
      name: "Hand over",
      colour: "green",
      items: [
        { title: "Final approval", start: 17, days: 2, show_client: true, priority: "high", description: "You approve the finished work." },
        { title: "Handover", start: 19, days: 2, show_client: true, priority: "medium", description: "The finished work and its files, in your files library." },
      ],
    },
  ],
  deliverables: [
    { title: "Scope and plan", kind: "document", stage: "Plan", item: "Agree the scope and plan" },
    { title: "Finished work", kind: "other", stage: "Hand over", item: "Final approval" },
  ],
  requests: [
    { title: "What you need and by when", details: "What the work is for, what a good result looks like, and any dates that matter.", due: 1 },
    { title: "Files and examples", details: "Anything we should work from: files, examples or earlier versions.", due: 3 },
  ],
  access: [],
};
