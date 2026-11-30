// Event OS in the app: its pages, the proposal, pass and enquiry pages
// anyone with the link opens, the Company settings tab, set-up step, data
// lists, help, the WhatsApp simulator's examples, Money's extra tabs
// (vendor payments and expenses), where its records open and its AI task
// names.

import { lazy } from "react";
import { page } from "../../app/page.tsx";
import type { UiProduct } from "../../app/registry.ts";
import { eventsRoutes } from "./routes.tsx";

const ProposalView = lazy(() => import("../public/ProposalView.tsx").then((m) => ({ default: m.ProposalView })));
const PassView = lazy(() => import("../public/PassView.tsx").then((m) => ({ default: m.PassView })));
const EnquiryForm = lazy(() => import("../public/EnquiryForm.tsx").then((m) => ({ default: m.EnquiryForm })));
const CompanyTab = lazy(() => import("./CompanyTab.tsx").then((m) => ({ default: m.CompanyTab })));
const PayoutsTab = lazy(() => import("./MoneyTabs.tsx").then((m) => ({ default: m.PayoutsTab })));
const ExpensesTab = lazy(() => import("./MoneyTabs.tsx").then((m) => ({ default: m.ExpensesTab })));

export const eventsUi: UiProduct = {
  id: "events",
  routes: eventsRoutes,
  publicRoutes: [
    { path: "/p/proposal/:token", element: page(<ProposalView />) },
    { path: "/p/pass/:token", element: page(<PassView />) },
    { path: "/enquire", element: page(<EnquiryForm />) },
  ],
  settingsTabs: [{ id: "company", label: "Company", panel: (d) => page(<CompanyTab d={d} />) }],
  setup: {
    text: "Add your price list and your vendors. Both can be imported from Excel or a CSV file.",
    links: [
      ["/import/package", "Import the price list"],
      ["/import/vendor", "Import vendors"],
    ],
  },
  exports: [
    ["enquiry", "Enquiries"],
    ["event", "Events"],
    ["guest", "Guests"],
    ["vendor", "Vendors"],
    ["invoice", "Invoices"],
    ["package", "Price list"],
  ],
  imports: [
    ["package", "Price list"],
    ["vendor", "Vendors"],
    ["customer", "Customers"],
  ],
  help: [
    ["Enquiries", "New enquiries from WhatsApp and the website land in Enquiries with the date, guests, city and budget pulled out. The first reply is drafted for approval."],
    ["Proposals", "Build a proposal from your price list; it shows your margin but the customer only sees prices. They accept online, and the payment milestones become draft invoices."],
    ["Guests and check-in", "Import the guest list, send invitations on WhatsApp with each guest's pass, and RSVPs are recorded as guests reply. On the day, scan passes or search names in Check-in."],
    ["Money", "Each event shows what the customer has paid, what's owed to vendors and the margin."],
  ],
  presets: () => [
    { text: "Hi, I'm Kavya. Planning my brother's wedding in Jaipur on 14 Feb, around 250 guests, budget 30 lakh" },
    { text: "Yes we will come, 4 of us" },
    { text: "Sorry, we can't make it" },
    { text: "Can you send the venue location?" },
  ],
  outcomes: {
    enquiry: "A new enquiry was created with what they said, and a first reply drafted.",
    rsvp: "Their RSVP was read.",
  },
  billing: {
    party: "customer",
    sub: "What customers have been billed and paid, what you've paid vendors, and what's overdue.",
    tabs: [
      { id: "payouts", label: "Paid to vendors", panel: page(<PayoutsTab />) },
      { id: "expenses", label: "Expenses", panel: page(<ExpensesTab />) },
    ],
    spent: "Paid out",
  },
  links: {
    event: (id) => `/events/${id}`,
    enquiry: (id) => `/enquiries/${id}`,
    guest: (_id, rec) => (rec?.parent_id ? `/events/${rec.parent_id}?tab=guests` : "/events"),
    vendor: (id) => `/vendors/${id}`,
    proposal: (id) => `/proposals/${id}`,
    customer: () => "/events",
  },
  aiTasks: { "events.enquiry": "Reading enquiries", "events.rsvp": "Reading RSVPs" },
};
