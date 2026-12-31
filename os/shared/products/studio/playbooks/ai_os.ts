// The AI OS rollout, in Actuate Ops' way of working: audit the work, test on
// past work, then shadow mode, assisted, and live. Each stage earns the
// right to the next. Mostly plain software, AI only where judgement is
// needed, and a person approves anything that matters.
import { workTools } from "./access.ts";
import type { Playbook } from "./types.ts";

export const AI_OS: Playbook = {
  service: "ai_os",
  name: "AI OS rollout",
  about: "One piece of your work moved onto an AI OS, step by step: audit, test on past work, shadow mode, assisted, then live. Mostly plain software, AI only where judgement is needed, and a person approves anything that matters. Each stage earns the right to the next.",
  billing: "one_time",
  stages: [
    {
      name: "Audit",
      colour: "blue",
      items: [
        { title: "Kick-off and goals", start: 0, days: 1, show_client: true, priority: "high", description: "We agree which piece of work to look at first, and what a good result looks like for you." },
        { title: "Watch the work being done", start: 1, days: 5, show_client: true, priority: "high", description: "We sit with your team and map each step: what comes in, who decides, what goes out, and where it goes wrong." },
        { title: "Collect past examples", start: 1, days: 6, show_client: true, priority: "high", description: "Real past cases and what was decided in each, to test against later." },
        { title: "Choose where AI helps", start: 5, days: 3, show_client: true, priority: "high", description: "Most steps become plain software. AI goes only where judgement is needed, and a person approves anything that matters." },
        { title: "Audit report and plan", start: 8, days: 2, show_client: true, priority: "high", description: "What we found, what we'll build first, and what stays with people, for you to approve." },
      ],
    },
    {
      name: "Test on past work",
      colour: "purple",
      items: [
        { title: "Build the first workflow", start: 10, days: 7, show_client: false, priority: "high", description: "Built into the tools your team already uses wherever possible, with every exception sent to a person." },
        { title: "Run it on past cases", start: 15, days: 4, show_client: true, priority: "high", description: "The workflow works through past cases, and we compare its answers with what your team decided." },
        { title: "Review the differences together", start: 19, days: 2, show_client: true, priority: "high", description: "We go through every case where it answered differently, and fix the cause." },
        { title: "Ready for shadow mode?", start: 21, days: 1, show_client: true, priority: "critical", description: "We move on only when you're happy with the results on past work." },
      ],
    },
    {
      name: "Shadow mode",
      colour: "orange",
      items: [
        { title: "Run in shadow mode", start: 22, days: 14, show_client: true, priority: "high", description: "It works on real cases alongside your team, but nothing it does reaches anyone. We compare its work with your team's." },
        { title: "Build for the exceptions", start: 25, days: 7, show_client: false, priority: "high", description: "Cases it can't handle go to a person, with the reason. Build for these, not just the easy cases." },
        { title: "Shadow results review", start: 36, days: 2, show_client: true, priority: "critical", description: "We review the results with you and decide together whether it's ready to assist." },
      ],
    },
    {
      name: "Assisted",
      colour: "teal",
      items: [
        { title: "Switch on assisted mode", start: 38, days: 1, show_client: true, priority: "high", description: "It drafts the work, and a person checks and approves each one before anything goes out." },
        { title: "Train your team", start: 39, days: 3, show_client: true, priority: "high", description: "Short sessions on approving, correcting and handing a case to a person." },
        { title: "Watch what people change", start: 38, days: 14, show_client: false, priority: "medium", description: "Every correction and refusal is reviewed, and the workflow improved from them." },
        { title: "Assisted results review", start: 52, days: 2, show_client: true, priority: "critical", description: "We decide with you which kinds of work, if any, may run on their own." },
      ],
    },
    {
      name: "Live",
      colour: "green",
      items: [
        { title: "Go live", start: 54, days: 1, show_client: true, priority: "critical", description: "The kinds of work you agreed run on their own. Anything that matters still waits for a person's approval." },
        { title: "Watch and improve", start: 54, days: 14, show_client: true, priority: "medium", description: "We check the results every week, review exceptions, and improve it." },
        { title: "Handover and what's next", start: 68, days: 2, show_client: true, priority: "medium", description: "How it works, who to call, and which piece of work to look at next." },
      ],
    },
  ],
  deliverables: [
    { title: "Audit report and plan", kind: "document", stage: "Audit", item: "Audit report and plan" },
    { title: "Results on past work", kind: "document", stage: "Test on past work", item: "Run it on past cases" },
    { title: "Shadow mode results", kind: "document", stage: "Shadow mode", item: "Shadow results review" },
    { title: "Team guide", kind: "document", stage: "Assisted", item: "Train your team", description: "How to approve, correct and hand over cases." },
    { title: "Go-live sign-off", kind: "other", stage: "Live", item: "Go live", description: "Your yes to the kinds of work that may run on their own." },
  ],
  requests: [
    { title: "Who owns this on your side", details: "One person who knows the work well and decides what the system may do.", due: 2 },
    { title: "Time with the people who do the work", details: "A few hours with the people who do this work today, so we see how it's really done.", due: 3 },
    { title: "The rules you follow", details: "Any written rules, price lists, templates or checklists used for this work.", due: 5 },
    { title: "Past examples", details: "Real past cases of this work, with what was decided in each, so we can test against them.", due: 6 },
  ],
  access: [workTools("A user on each tool the work runs in, with the same role as the people who do the work (not an admin)")],
};
