// The CRM set-up playbook: learn how enquiries are handled today, set up the
// pipeline and fields, import the data, train the team, then go live after
// a trial run alongside the current way of working.
import { HOSTING_FORMS, workTools } from "./access.ts";
import type { Playbook } from "./types.ts";

export const CRM: Playbook = {
  service: "crm",
  name: "CRM set-up",
  about: "A CRM set up around how your team sells: the pipeline, the fields, your data imported, everyone trained, then a two-week trial run alongside your current way of working before go-live.",
  billing: "one_time",
  stages: [
    {
      name: "Discovery",
      colour: "blue",
      items: [
        { title: "Discovery workshop", start: 0, days: 1, show_client: true, priority: "high", description: "We walk through how an enquiry becomes a customer today: where enquiries come from, who follows up, and what gets written down." },
        { title: "Collect current lists and sheets", start: 1, days: 5, show_client: true, priority: "medium", description: "Your current customer lists, enquiry sheets and quotation formats, as they are." },
        { title: "Map the current process", start: 1, days: 4, show_client: true, priority: "high", description: "A one-page picture of your sales steps today, with the gaps, for you to check." },
        { title: "Agree the pipeline and fields", start: 5, days: 2, show_client: true, priority: "high", description: "The stages an enquiry moves through and the details recorded at each, for you to approve." },
      ],
    },
    {
      name: "Set-up",
      colour: "purple",
      items: [
        { title: "Pipeline and stages", start: 7, days: 4, show_client: false, priority: "high", description: "The agreed stages, with the rule for moving an enquiry from one to the next." },
        { title: "Fields and forms", start: 9, days: 4, show_client: false, priority: "high", description: "The details you record, with required fields kept to the few that matter." },
        { title: "Users and roles", start: 11, days: 3, show_client: true, priority: "medium", description: "Each person gets their own sign-in and sees what their role needs." },
        { title: "Connect enquiry sources", start: 12, days: 6, show_client: true, priority: "high", description: "Website forms and other sources flow into the CRM, tested with sample enquiries." },
        { title: "Reminders and follow-ups", start: 15, days: 4, show_client: false, priority: "medium", description: "Follow-up dates and reminders, so no enquiry is forgotten." },
      ],
    },
    {
      name: "Import",
      colour: "orange",
      items: [
        { title: "Clean the data", start: 18, days: 4, show_client: false, priority: "high", description: "Duplicates merged, and phone numbers and emails tidied, before anything is imported." },
        { title: "Test import", start: 22, days: 2, show_client: true, priority: "high", description: "A small sample imported first, for you to check." },
        { title: "Full import", start: 24, days: 2, show_client: true, priority: "high", description: "All current customers and open enquiries loaded and spot-checked." },
      ],
    },
    {
      name: "Training",
      colour: "teal",
      items: [
        { title: "Training sessions", start: 26, days: 3, show_client: true, priority: "high", description: "Short hands-on sessions for each role, on the real system with your own data." },
        { title: "Quick guide", start: 26, days: 4, show_client: true, priority: "medium", description: "A short guide to the everyday steps, for new staff too." },
      ],
    },
    {
      name: "Go-live",
      colour: "green",
      items: [
        { title: "Trial run alongside your current way", start: 30, days: 14, show_client: true, priority: "high", description: "The CRM runs alongside your current way of working, and we fix what gets in the way." },
        { title: "Go-live", start: 44, days: 1, show_client: true, priority: "critical", description: "From today, every new enquiry is handled in the CRM." },
        { title: "Check-in after go-live", start: 58, days: 1, show_client: true, priority: "medium", description: "We check the CRM is being used, and fix what slows people down." },
      ],
    },
  ],
  deliverables: [
    { title: "Current process map", kind: "document", stage: "Discovery", item: "Map the current process" },
    { title: "Pipeline and fields", kind: "document", stage: "Discovery", item: "Agree the pipeline and fields" },
    { title: "Quick guide", kind: "document", stage: "Training", item: "Quick guide" },
    { title: "Go-live sign-off", kind: "other", stage: "Go-live", item: "Go-live", description: "Your yes to handling every new enquiry in the CRM." },
  ],
  requests: [
    { title: "Who owns the CRM on your side", details: "One person who decides on stages, fields and rules, and approves go-live.", due: 2 },
    { title: "Staff list and roles", details: "Everyone who will use the CRM, their role, and the products or areas each one handles.", due: 3 },
    { title: "Current lists and sheets", details: "Your customer lists, enquiry sheets and exports from the tools you use now, as they are.", due: 5 },
    { title: "Quotation formats", details: "Your current quotation formats, so the CRM records the right products and details.", due: 7 },
    { title: "Training times", details: "Times that suit each team for a short training session.", due: 21 },
  ],
  access: [
    HOSTING_FORMS,
    workTools("A user on each tool that holds your customers and enquiries today, with read-only access where the tool offers it, so we can export them"),
  ],
};
