// Jewellery OS, for a jewellery design studio that makes custom pieces and
// sells ready stock: today's rates and one price calculator, the catalogue
// and stock, custom orders with stages and online design approval, repairs,
// craftsmen and the metal they hold, old gold exchange, savings plans,
// consultations, billing with the PAN and cash checks, and a website that
// prices pieces at today's rate.

import { COMMON, type ProductPack } from "../kit.ts";
import { JEWELLERY_ENTITIES, JEWELLERY_PAY_MODES, JEWELLERY_PROTECTED } from "./entities.ts";
import { JEWELLERY_TEMPLATES } from "./templates.ts";
export type * from "./site.ts";

export const jewellery: ProductPack = {
  def: {
    id: "jewellery",
    name: "Jewellery OS",
    tagline: "End-to-end jewellery studio management",
    customer: { entity: "customer", one: "customer", many: "customers" },
    business: { noun: "studio", full: "jewellery studio" },
    modules: [
      COMMON.dashboard,
      { id: "rates", label: "Rates and pricing", about: "Today's gold, silver and platinum rates, set each morning, and the one price calculator everything uses.", core: true },
      { id: "customers", label: "Customers", about: "Customers with their PAN, ring size, likes and occasions, and design enquiries.", core: true },
      { id: "catalogue", label: "Catalogue and stock", about: "Every piece with its tag, weights, stones and HUID, priced at today's rate, and stock by purity." },
      { id: "orders", label: "Custom orders", about: "Brief to delivery: stages, CAD designs the customer approves online, quotes, advances and locked rates." },
      { id: "workshop", label: "Workshop", about: "Orders being made, repairs and job work for the craftsmen, without prices." },
      { id: "repairs", label: "Repairs", about: "Job cards with weights in and out, a quote, a ready date and a WhatsApp message when it's ready." },
      { id: "craftsmen", label: "Craftsmen and job work", about: "Karigars, their labour rates, metal issued and received, and who holds how much gold." },
      { id: "oldgold", label: "Old gold", about: "Old gold tested and valued at today's rate, then used towards a bill or an order." },
      { id: "plans", label: "Savings plans", about: "Monthly plans with the studio's bonus, instalment reminders and redemption." },
      { id: "consultations", label: "Consultations", about: "Design consultations in the studio or on a video call, booked from WhatsApp and the website." },
      { ...COMMON.billing, about: "Bills made by the calculator, with UPI links, the PAN check above ₹2 lakh and the cash limit." },
      { id: "costs", label: "Costs", about: "Cost prices of stock, for the owner and accounts only.", core: true },
      COMMON.messages,
      COMMON.queue,
      { ...COMMON.reports, about: "Sales by category and purity, making earned, orders on time, stock value, craftsmen's balances and repairs." },
      COMMON.team,
      COMMON.settings,
    ],
    roles: [
      { id: "owner", label: "Owner", about: "Everything, including costs, settings and the team.", admin: true, access: "all" },
      {
        id: "sales",
        label: "Sales",
        about: "Customers, the catalogue, orders, repairs, consultations, billing and WhatsApp. No costs.",
        access: { dashboard: "view", rates: "view", customers: "edit", catalogue: "edit", orders: "edit", workshop: "view", repairs: "edit", consultations: "edit", billing: "edit", messages: "edit", queue: "edit" },
      },
      {
        id: "craftsman",
        label: "Craftsman",
        about: "Orders' work stages, repairs and job work in the workshop. No money.",
        // No "Needs a person": its WhatsApp replies quote rates and prices.
        access: { dashboard: "view", workshop: "edit" },
      },
      {
        id: "accounts",
        label: "Accounts",
        about: "Rates, billing and payments, old gold, savings plans, craftsmen's balances, costs and reports.",
        access: { dashboard: "view", rates: "edit", customers: "edit", catalogue: "view", orders: "view", repairs: "view", craftsmen: "edit", oldgold: "edit", plans: "edit", billing: "edit", costs: "edit", reports: "view", messages: "view", queue: "edit" },
      },
    ],
    nav: [
      { to: "/", label: "Today", icon: "home", module: "dashboard" },
      { to: "/rates", label: "Rates", icon: "rupee", module: "rates" },
      { to: "/calculator", label: "Price calculator", icon: "file", module: "rates" },
      { to: "/catalogue", label: "Catalogue", icon: "store", module: "catalogue" },
      { to: "/orders", label: "Orders", icon: "sparkles", module: "orders" },
      { to: "/workshop", label: "Workshop", icon: "layers", module: "workshop" },
      { to: "/repairs", label: "Repairs", icon: "refresh", module: "repairs" },
      { to: "/craftsmen", label: "Craftsmen", icon: "briefcase", module: "craftsmen" },
      { to: "/old-gold", label: "Old gold", icon: "scale", module: "oldgold" },
      { to: "/plans", label: "Savings plans", icon: "bank", module: "plans" },
      { to: "/consultations", label: "Consultations", icon: "calendar", module: "consultations" },
      { to: "/customers", label: "Customers", icon: "users", module: "customers" },
      { to: "/billing", label: "Billing", icon: "receipt", module: "billing" },
      { to: "/messages", label: "WhatsApp", icon: "chat", module: "messages" },
      { to: "/queue", label: "Needs a person", icon: "inbox", module: "queue" },
      { to: "/reports", label: "Reports", icon: "chart", module: "reports" },
      { to: "/settings", label: "Settings", icon: "settings", module: "settings" },
    ],
    demo: { name: "Kanak Jewellery Studio", short: "Kanak", colour: "#a16207", city: "Banjara Hills, Hyderabad", owner: "Nandini Reddy" },
  },
  own: JEWELLERY_ENTITIES,
  entities: ["invoice", "payment", ...JEWELLERY_ENTITIES.map((e) => e.name)],
  // Payments can be old gold or a savings plan as well as the usual ways.
  words: { payment: { fields: { mode: { options: JEWELLERY_PAY_MODES } } } },
  protected: JEWELLERY_PROTECTED,
  templates: JEWELLERY_TEMPLATES,
  workflows: [
    { id: "replies", label: "WhatsApp replies", about: "Replies to customers' messages: today's rates, prices, where an order or repair is, old gold, ring sizes and consultations.", auto: "Rates, prices worked out from today's rates, order and repair updates and consultation times go out on their own. Design enquiries and anything unclear wait for a person." },
    { id: "updates", label: "Order and repair updates", about: "Designs to approve, and messages when an order or repair is ready to collect.", auto: "Sent as soon as they're made, without a person." },
    { id: "reminders", label: "Reminders and greetings", about: "Savings plan instalment reminders, and birthday and anniversary greetings to customers who said yes.", auto: "Sent on schedule without a person." },
  ],
  leads: ["callback", "old_gold_test"],
};
