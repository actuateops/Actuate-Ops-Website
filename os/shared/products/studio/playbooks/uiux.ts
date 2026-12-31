// The UI and UX design playbook: learn the tasks, map the journeys, draw
// wireframes, design the screens, test a prototype with real people, then
// hand developers a file they can build from.
import { ANALYTICS_VIEW, workTools } from "./access.ts";
import type { Playbook } from "./types.ts";

export const UIUX: Playbook = {
  service: "uiux",
  name: "UI and UX design",
  about: "Screens for your website or app that are clear on the first visit: user journeys, wireframes, visual designs for phone and desktop, and a clickable prototype tried with real people before anything is built. Your developers get a design file they can build from.",
  billing: "one_time",
  stages: [
    {
      name: "Discovery",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree what the screens are for, who uses them, who approves the designs, and the dates in this plan." },
        { title: "Review the current screens", start: 1, days: 5, show_client: true, priority: "medium", description: "What works and what gets in the way on your current site or app, from a walk-through and your visitor figures." },
        { title: "Talk to people who use it", start: 2, days: 7, show_client: true, priority: "high", description: "Short calls with a few customers or staff about the tasks they come to do." },
        { title: "Agree the main tasks", start: 8, days: 2, show_client: true, priority: "high", description: "The tasks the screens must make easy, in order of importance, for you to approve." },
      ],
    },
    {
      name: "Journeys and wireframes",
      colour: "purple",
      items: [
        { title: "User journeys", start: 10, days: 4, show_client: true, priority: "high", description: "The steps a person takes for each main task, from arriving to done." },
        { title: "Wireframes of the key screens", start: 12, days: 7, show_client: true, priority: "high", description: "Plain black-and-white layouts of the key screens, so we agree what goes where before the look." },
        { title: "Wireframe review", start: 19, days: 2, show_client: true, priority: "high", description: "We walk you through the wireframes and note what to change." },
      ],
    },
    {
      name: "Visual design",
      colour: "pink",
      items: [
        { title: "Visual style", start: 21, days: 4, show_client: true, priority: "high", description: "Colours, type, buttons and spacing for screens, from your brand." },
        { title: "Key screens for phone and desktop", start: 23, days: 8, show_client: true, priority: "high", description: "The key screens in the approved style, on a phone and a laptop." },
        { title: "Changes from your feedback", start: 31, days: 3, show_client: true, priority: "medium", description: "We make the changes you asked for and send the designs again." },
      ],
    },
    {
      name: "Prototype and testing",
      colour: "orange",
      items: [
        { title: "Clickable prototype", start: 33, days: 4, show_client: true, priority: "high", description: "The designs linked together, so the main tasks can be tried on a phone or laptop." },
        { title: "Try it with people", start: 37, days: 4, show_client: true, priority: "high", description: "We watch a few people try the main tasks on the prototype, and note where they get stuck." },
        { title: "Fixes from testing", start: 41, days: 3, show_client: true, priority: "medium", description: "We change the designs where people got stuck, and tell you what changed and why." },
      ],
    },
    {
      name: "Handover",
      colour: "green",
      items: [
        { title: "Accessibility notes", start: 44, days: 3, show_client: false, priority: "medium", description: "Contrast, focus order, labels and touch sizes noted for each component, to meet WCAG 2.2 AA." },
        { title: "Design file and component list", start: 44, days: 4, show_client: true, priority: "high", description: "A design file your developers can build from, with every component, its states and the spacing rules." },
        { title: "Final design approval", start: 47, days: 1, show_client: true, priority: "critical", description: "You approve the final designs." },
        { title: "Handover call with your developers", start: 48, days: 1, show_client: true, priority: "high", description: "We walk your developers through the file and answer their questions." },
      ],
    },
  ],
  deliverables: [
    { title: "User journeys", kind: "document", stage: "Journeys and wireframes", item: "User journeys" },
    { title: "Wireframes", kind: "design", stage: "Journeys and wireframes", item: "Wireframes of the key screens" },
    { title: "Key screen designs", kind: "design", stage: "Visual design", item: "Key screens for phone and desktop" },
    { title: "Clickable prototype", kind: "design", stage: "Prototype and testing", item: "Clickable prototype" },
    { title: "Design file and component list", kind: "document", stage: "Handover", item: "Design file and component list" },
  ],
  requests: [
    { title: "Who approves the designs", details: "One person who approves the wireframes and designs, and how they'd like us to reach them.", due: 2 },
    { title: "Your brand files", details: "Your logo, brand colours, fonts and any brand guide.", due: 3 },
    { title: "Known problems with the current screens", details: "Complaints, questions customers keep asking, and anything your team works around.", due: 5 },
    { title: "People we may talk to", details: "A few customers or staff willing to have a short call with us, and the best way to reach them.", due: 5 },
    { title: "Who will build the designs", details: "Your developers or the company building the screens, so we agree the design file's format with them early.", due: 7 },
  ],
  access: [ANALYTICS_VIEW, workTools("A user on your current app or site, for our team email, with the same role your customers or staff have, so we see what they see")],
};
