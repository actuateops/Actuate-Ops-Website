// The support playbook, billed monthly: a named person who learns the
// client's set-up first, then handles requests as they come, keeps a list
// of where each stands, and checks in each month. The plan holds the
// set-up and the first month.
import { HOSTING_SUPPORT } from "./access.ts";
import type { Playbook } from "./types.ts";

export const SUPPORT: Playbook = {
  service: "support",
  name: "Support",
  about: "A named person to message when something needs changing or stops working, through the portal, email or WhatsApp. They learn your set-up first, then handle each request or bring in the right person, keep a list of where each one stands, and check in with you every month.",
  billing: "monthly",
  stages: [
    {
      name: "Set-up",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We introduce your named contact, and agree how to reach us, the reply times, and what counts as urgent." },
        { title: "Learn your set-up", start: 1, days: 7, show_client: false, priority: "high", description: "Your systems, accounts and who looks after each, written down so anyone on our team can help." },
        { title: "How to ask for help", start: 2, days: 3, show_client: true, priority: "high", description: "A short note for your team on raising a request in the portal, by email or on WhatsApp, and what to include." },
        { title: "Open requests list", start: 3, days: 2, show_client: true, priority: "medium", description: "One list in the portal of every open request and where it stands." },
      ],
    },
    {
      name: "Monthly support",
      colour: "green",
      items: [
        { title: "Requests handled", start: 7, days: 28, show_client: true, priority: "high", description: "Each request answered by your named person, or passed to the right specialist." },
        { title: "Short guides for your team", start: 14, days: 14, show_client: true, priority: "medium", description: "How-to notes for the questions your team asks most." },
        { title: "Monthly summary", start: 33, days: 2, show_client: true, priority: "medium", description: "What was asked, what was done, and what's still open." },
        { title: "Monthly check-in", start: 34, days: 1, show_client: true, priority: "medium", description: "We go through the month's requests and anything you're planning, with advice before you start something new." },
      ],
    },
  ],
  deliverables: [{ title: "How to ask for help", kind: "document", stage: "Set-up", item: "How to ask for help" }],
  requests: [
    { title: "Who may raise requests", details: "The people at your company who may ask us for help, and how each prefers to reach us.", due: 2 },
    { title: "What counts as urgent", details: "The problems that stop your business, so we treat them first.", due: 3 },
    { title: "Your systems and accounts", details: "The website, apps and tools we support, and who at your company looks after each.", due: 5 },
  ],
  access: [HOSTING_SUPPORT],
};
