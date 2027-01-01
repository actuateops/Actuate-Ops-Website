// The mobile app playbook: from sketches and a prototype to native iPhone
// and Android apps in both stores. The developer accounts start in the
// first week, because Apple and Google check the company first.
import { APP_STORE, PLAY_CONSOLE } from "./access.ts";
import type { Playbook } from "./types.ts";

export const MOBILE: Playbook = {
  service: "mobile",
  name: "Mobile app",
  about: "Native iPhone and Android apps, from first sketches to the App Store and Google Play. Your team tests the app on their own phones before it's sent to the stores, and the stores' own review comes before release.",
  billing: "one_time",
  stages: [
    {
      name: "Discovery",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree what the app is for, who uses it, the features of the first version, and the dates in this plan." },
        { title: "Developer accounts in your name", start: 1, days: 14, show_client: true, priority: "critical", description: "Apple and Google developer accounts opened in your company's name. Both check the company first, so this starts now." },
        { title: "Sketch the main screens", start: 1, days: 6, show_client: true, priority: "high", description: "Rough sketches of the main screens and how they link, for you to comment on." },
        { title: "Agree the first version", start: 7, days: 2, show_client: true, priority: "high", description: "The features in the first version and what waits for later, for you to approve." },
      ],
    },
    {
      name: "Prototype",
      colour: "purple",
      items: [
        { title: "Clickable prototype", start: 9, days: 7, show_client: true, priority: "high", description: "The main screens linked together, to try on a phone before anything is built." },
        { title: "Try it with your team", start: 16, days: 3, show_client: true, priority: "high", description: "A few people try the prototype while we watch and take notes." },
        { title: "Prototype approval", start: 19, days: 2, show_client: true, priority: "high", description: "You approve the prototype, so the build can start." },
      ],
    },
    {
      name: "Build",
      colour: "orange",
      items: [
        { title: "App structure and sign-in", start: 21, days: 8, show_client: true, priority: "high", description: "Sign-in and the app's basic structure, on iPhone and Android." },
        { title: "Main features", start: 24, days: 24, show_client: true, priority: "high", description: "The features of the first version, built screen by screen." },
        { title: "Automated tests", start: 24, days: 26, show_client: false, priority: "medium", description: "Tests that run on every change, so new work doesn't break what already works." },
        { title: "Notifications", start: 40, days: 5, show_client: true, priority: "medium", description: "The notifications we agreed, with a way for each person to turn them off." },
      ],
    },
    {
      name: "Test on real phones",
      colour: "teal",
      items: [
        { title: "Test versions for your team", start: 50, days: 10, show_client: true, priority: "high", description: "Test versions sent to your team's phones through Apple's TestFlight and Google Play's internal testing." },
        { title: "Checks on older and smaller phones", start: 52, days: 6, show_client: false, priority: "medium", description: "The app checked on older and smaller phones, with large text and screen readers." },
        { title: "Fixes from testing", start: 55, days: 8, show_client: true, priority: "high", description: "We fix what testing found and send a new test version." },
      ],
    },
    {
      name: "Store listings",
      colour: "pink",
      items: [
        { title: "Store listing text and screenshots", start: 56, days: 6, show_client: true, priority: "high", description: "The app's name, description and screenshots for each store, for your approval." },
        { title: "Privacy details for the stores", start: 58, days: 4, show_client: true, priority: "high", description: "The stores ask what data the app collects and why. We fill this in from how the app works, for you to confirm." },
        { title: "Final sign-off", start: 62, days: 1, show_client: true, priority: "critical", description: "You approve the app to be sent to the stores." },
        { title: "Send to the App Store and Google Play", start: 63, days: 1, show_client: true, priority: "critical", description: "Both versions sent to the stores for their review." },
        { title: "Store review", start: 63, days: 7, show_client: true, priority: "high", description: "Apple and Google review each app. We answer their questions and make any changes they ask for." },
      ],
    },
    {
      name: "Release",
      colour: "green",
      items: [
        { title: "Release in the stores", start: 70, days: 1, show_client: true, priority: "critical", description: "The app goes live in both stores on the day we agree." },
        { title: "Release-week checks", start: 70, days: 7, show_client: false, priority: "high", description: "Crash reports, store reviews and sign-ins checked every day." },
        { title: "Handover and update plan", start: 74, days: 4, show_client: true, priority: "high", description: "The app's code, every account and who has access, and a plan for updates as phones and store rules change." },
        { title: "One-month review", start: 84, days: 1, show_client: true, priority: "medium", description: "We look at the first month together: what the stores' figures show, what people ask for, and what to improve." },
      ],
    },
  ],
  deliverables: [
    { title: "Screen sketches", kind: "design", stage: "Discovery", item: "Sketch the main screens" },
    { title: "Clickable prototype", kind: "design", stage: "Prototype", item: "Clickable prototype" },
    { title: "Store listings", kind: "copy", stage: "Store listings", item: "Store listing text and screenshots" },
    { title: "Final app sign-off", kind: "other", stage: "Store listings", item: "Final sign-off", description: "The tested app, approved to be sent to the stores." },
    { title: "Handover pack", kind: "document", stage: "Release", item: "Handover and update plan" },
  ],
  requests: [
    { title: "Who decides on the app", details: "One person who decides on features and approves the prototype and the release.", due: 2 },
    { title: "Apple and Google developer accounts", details: "Open an Apple Developer Program membership and a Google Play developer account in your company's name, or tell us if you have them. We'll help with the steps.", due: 5 },
    { title: "Logo and brand files", details: "Your logo in the best format you have, and your brand colours and fonts.", due: 5 },
    { title: "Support details for the stores", details: "The support email, website and privacy policy address the stores will show for your app.", due: 21 },
    { title: "Testers and their phones", details: "The people who'll test the app, the email each uses for Apple or Google, and whether they have an iPhone or an Android phone.", due: 30 },
  ],
  access: [APP_STORE, PLAY_CONSOLE],
};
