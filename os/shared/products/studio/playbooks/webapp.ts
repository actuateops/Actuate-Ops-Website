// The web app and portal playbook: discovery, a clickable prototype tried
// with the client's own people, the build with demos along the way, testing
// with their team, then launch and a plan for the next features.
import { DNS, workTools } from "./access.ts";
import type { Playbook } from "./types.ts";

export const WEBAPP: Playbook = {
  service: "webapp",
  name: "Web app or portal",
  about: "A web app or portal built around how your business works, with sign-in and the right permissions for each kind of user. You try a clickable prototype before we build, see progress demos along the way, and test it with your team before it goes live.",
  billing: "one_time",
  stages: [
    {
      name: "Discovery",
      colour: "blue",
      items: [
        { title: "Kick-off workshop", start: 0, days: 1, show_client: true, priority: "high", description: "We walk through the work the app should handle, who does it today, and what gets in the way." },
        { title: "Map the tasks the app should handle", start: 1, days: 5, show_client: true, priority: "high", description: "Every task, who does it and what they need to see, for you to check." },
        { title: "Users and roles", start: 3, days: 3, show_client: true, priority: "high", description: "The kinds of people who'll use the app, and what each may see and change." },
        { title: "Data and connections", start: 3, days: 5, show_client: true, priority: "medium", description: "What the app keeps, where it comes from, and which of your tools it must talk to." },
        { title: "Agree the first release", start: 8, days: 2, show_client: true, priority: "high", description: "The features in the first release and what waits for later, for you to approve." },
      ],
    },
    {
      name: "Prototype",
      colour: "purple",
      items: [
        { title: "Clickable prototype", start: 10, days: 7, show_client: true, priority: "high", description: "The main screens linked together, so you can click through the tasks before anything is built." },
        { title: "Try it with your team", start: 17, days: 3, show_client: true, priority: "high", description: "A few of the people who'll use the app try the prototype while we watch and take notes." },
        { title: "Changes from what we learned", start: 19, days: 3, show_client: true, priority: "medium", description: "We change the prototype where people got stuck." },
        { title: "Prototype approval", start: 22, days: 2, show_client: true, priority: "high", description: "You approve the prototype, so the build can start." },
      ],
    },
    {
      name: "Build",
      colour: "orange",
      items: [
        { title: "Sign-in and roles", start: 24, days: 7, show_client: true, priority: "high", description: "Each person signs in with their own account and sees what their role allows." },
        { title: "Main features", start: 26, days: 24, show_client: true, priority: "high", description: "The tasks in the first release, built screen by screen." },
        { title: "Automated tests", start: 26, days: 24, show_client: false, priority: "medium", description: "Tests that run on every change, so new work doesn't break what already works." },
        { title: "First progress demo", start: 37, days: 1, show_client: true, priority: "medium", description: "We show you what's built so far on a test copy." },
        { title: "Admin screens", start: 38, days: 8, show_client: true, priority: "medium", description: "Screens for your team to manage users, settings and records." },
        { title: "Connections to your tools", start: 38, days: 9, show_client: true, priority: "high", description: "The app reads and writes the agreed data in your other tools, tested with sample records." },
        { title: "Second progress demo", start: 50, days: 1, show_client: true, priority: "medium", description: "The first release, nearly complete, on a test copy." },
      ],
    },
    {
      name: "Test",
      colour: "teal",
      items: [
        { title: "Security and permission checks", start: 51, days: 4, show_client: true, priority: "critical", description: "We check each role sees only what it should, and the app's security basics." },
        { title: "Testing with your team", start: 54, days: 7, show_client: true, priority: "high", description: "Your team uses the app on a test copy with sample data and lists anything to fix." },
        { title: "Fixes from testing", start: 58, days: 6, show_client: true, priority: "high", description: "We fix what testing found and tell you when each fix is ready to check." },
      ],
    },
    {
      name: "Launch",
      colour: "green",
      items: [
        { title: "Final sign-off", start: 64, days: 1, show_client: true, priority: "critical", description: "You approve the app for launch." },
        { title: "Go-live", start: 65, days: 1, show_client: true, priority: "critical", description: "The app goes live at its address, with your real data." },
        { title: "Launch-week checks", start: 65, days: 7, show_client: false, priority: "high", description: "Errors, sign-ins and speed checked every day in the first week." },
        { title: "Training", start: 66, days: 2, show_client: true, priority: "high", description: "Short sessions for each role on the live app." },
        { title: "Handover notes and next features", start: 68, days: 5, show_client: true, priority: "medium", description: "How the app is built and run, every account and who has access, and a plan for the next features." },
      ],
    },
  ],
  deliverables: [
    { title: "Task map", kind: "document", stage: "Discovery", item: "Map the tasks the app should handle" },
    { title: "First release", kind: "document", stage: "Discovery", item: "Agree the first release", description: "The features in the first release, and what waits for later." },
    { title: "Clickable prototype", kind: "design", stage: "Prototype", item: "Clickable prototype" },
    { title: "Final app sign-off", kind: "other", stage: "Launch", item: "Final sign-off", description: "The tested app on its test copy, approved for launch." },
    { title: "Handover notes", kind: "document", stage: "Launch", item: "Handover notes and next features" },
  ],
  requests: [
    { title: "Who decides on the app", details: "One person who decides on features and approves the prototype and the launch.", due: 2 },
    { title: "Who will use it", details: "The kinds of people who'll use the app (staff, customers, partners), roughly how many of each, and what each must and mustn't see.", due: 3 },
    { title: "How the work is done today", details: "Sheets, forms, emails or screenshots of how this work is done now, as they are.", due: 5 },
    { title: "Rules and exceptions", details: "The rules the app must follow, and the unusual cases your team handles by hand.", due: 7 },
    { title: "Testers on your side", details: "A few people who'll try the prototype and test the app before launch, and when they're free.", due: 14 },
  ],
  access: [DNS, workTools("A user on each tool the app must connect to, for our team email, with the same role your staff use, so we can build and test the connections")],
};
