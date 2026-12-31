// The integrations playbook: marketplace lead feeds (IndiaMART,
// ExporterIndia), WhatsApp Business and call tracking into the client's
// CRM. Every connection is tested on past data before it's switched on,
// and switched on one at a time.
import { CALL_TRACKING, CRM_ADMIN, LEAD_FEEDS, WHATSAPP_CRM } from "./access.ts";
import type { Playbook } from "./types.ts";

export const INTEGRATIONS: Playbook = {
  service: "integrations",
  name: "Integrations",
  about: "Enquiries from IndiaMART and ExporterIndia, WhatsApp Business chats and tracked calls flowing into your CRM, so nobody types a lead twice. Each connection is tested on your past leads first, then switched on one at a time, with alerts if one stops, a log of what moved, and notes on each.",
  billing: "one_time",
  stages: [
    {
      name: "Map",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree which lead sources to connect first, and who on your side checks the results." },
        { title: "Map your tools and where data is typed twice", start: 1, days: 5, show_client: true, priority: "high", description: "Every place enquiries arrive and every place they're typed again, for you to check." },
        { title: "Agree the fields for each source", start: 5, days: 3, show_client: true, priority: "high", description: "Which details from each source go into which CRM field, how duplicates are spotted, and who each new lead goes to." },
      ],
    },
    {
      name: "Marketplace lead feeds",
      colour: "purple",
      items: [
        { title: "IndiaMART lead feed", start: 8, days: 6, show_client: true, priority: "high", description: "New IndiaMART enquiries go into your CRM with the buyer's details, the product and the message." },
        { title: "ExporterIndia lead feed", start: 10, days: 6, show_client: true, priority: "high", description: "The same for ExporterIndia enquiries, or a daily import where the site offers no automatic feed." },
        { title: "Test the feeds on past leads", start: 14, days: 4, show_client: true, priority: "critical", description: "Past leads from each marketplace run through the connection into a test pipeline, and each one checked against what your team logged, before the feed is switched on." },
      ],
    },
    {
      name: "WhatsApp and calls",
      colour: "orange",
      items: [
        { title: "WhatsApp Business into the CRM", start: 14, days: 8, show_client: true, priority: "high", description: "Chats with new enquirers linked to their lead in the CRM, so your team sees the whole conversation." },
        { title: "Call tracking into the CRM", start: 16, days: 8, show_client: true, priority: "high", description: "Calls to your tracked numbers logged against the lead, with the source, time and length." },
        { title: "Test on past chats and calls", start: 22, days: 4, show_client: true, priority: "critical", description: "Past chats and calls replayed into the test pipeline and checked, before going live." },
      ],
    },
    {
      name: "Switch on",
      colour: "teal",
      items: [
        { title: "Switch on one source at a time", start: 26, days: 7, show_client: true, priority: "critical", description: "Each connection switched on in turn, with your team checking the new leads in its first days." },
        { title: "Alerts if a connection stops", start: 26, days: 4, show_client: true, priority: "high", description: "We're told at once if a connection stops or a lead fails to arrive, and so are you if you'd like." },
        { title: "Log of what moved", start: 28, days: 3, show_client: false, priority: "medium", description: "A simple log of every lead that moved and when, so a missing one can be traced." },
      ],
    },
    {
      name: "Handover",
      colour: "green",
      items: [
        { title: "Notes on each connection", start: 33, days: 4, show_client: true, priority: "medium", description: "What each connection does, what it needs to keep working, and what to do if it stops." },
        { title: "Training for your team", start: 35, days: 1, show_client: true, priority: "medium", description: "How leads now arrive, what to do with a duplicate, and what an alert means." },
        { title: "Check-in after a month", start: 63, days: 1, show_client: true, priority: "medium", description: "We check every source's leads against the CRM for the month, and fix anything that slipped through." },
      ],
    },
  ],
  deliverables: [
    { title: "Tool map", kind: "document", stage: "Map", item: "Map your tools and where data is typed twice" },
    { title: "Fields for each source", kind: "document", stage: "Map", item: "Agree the fields for each source" },
    { title: "Test results on past leads", kind: "document", stage: "Marketplace lead feeds", item: "Test the feeds on past leads", description: "Each past lead, what the connection made of it, and any differences, for your yes before switching on." },
    { title: "Test results on past chats and calls", kind: "document", stage: "WhatsApp and calls", item: "Test on past chats and calls" },
    { title: "Notes on each connection", kind: "document", stage: "Handover", item: "Notes on each connection" },
  ],
  requests: [
    { title: "Who checks the results", details: "One person who knows your leads well and checks the tests before each connection is switched on.", due: 2 },
    { title: "Your lead sources", details: "Every place enquiries come from today: marketplaces, WhatsApp numbers, phone numbers, website forms and others.", due: 3 },
    { title: "Past leads for testing", details: "Exports of recent leads from each marketplace and from your CRM, so we can test each connection on real past data.", due: 5 },
    { title: "Your lead rules", details: "Who gets each kind of lead, and what your team does with a duplicate.", due: 5 },
    { title: "Your tracked numbers", details: "The phone numbers you show on each marketplace, your website and your ads, and which service provides them.", due: 7 },
  ],
  access: [CRM_ADMIN, LEAD_FEEDS, WHATSAPP_CRM, CALL_TRACKING],
};
