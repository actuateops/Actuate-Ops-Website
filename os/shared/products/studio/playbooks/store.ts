// The online store playbook: a store from kick-off to a month after launch.
// The catalogue starts first, because products, prices and photos take the
// longest; payments and the stock link are proved with test orders before
// launch.
import { DNS, EMAIL_SETTINGS, PAYMENTS, REGISTRAR, workTools } from "./access.ts";
import type { Playbook } from "./types.ts";

export const STORE: Playbook = {
  service: "store",
  name: "Online store",
  about: "An online store with a catalogue, cart, payments and delivery options, linked to your stock. The catalogue starts first, because products, prices and photos take longest. Launch is planned for the seventh week, once test orders and refunds work from start to finish.",
  billing: "one_time",
  stages: [
    {
      name: "Kick-off",
      colour: "blue",
      items: [
        { title: "Kick-off call", start: 0, days: 1, show_client: true, priority: "high", description: "We agree what you'll sell online, where you deliver, how customers pay, who approves the store, and the dates in this plan." },
        { title: "Payment account in your name", start: 1, days: 10, show_client: true, priority: "critical", description: "You open a payment account in your company's name with the provider we agree. The provider checks your documents first, so this starts now." },
        { title: "Agree the categories and pages", start: 2, days: 3, show_client: true, priority: "high", description: "The product categories, the main pages and how customers find a product, for you to confirm." },
      ],
    },
    {
      name: "Catalogue",
      colour: "purple",
      items: [
        { title: "Product sheet", start: 3, days: 2, show_client: true, priority: "high", description: "One sheet with a row per product: name, price, sizes or options, stock and photos. We send it to you to fill in." },
        { title: "Products, prices and stock from you", start: 5, days: 10, show_client: true, priority: "high", description: "You fill in the product sheet. We check the rows as they come in." },
        { title: "Product descriptions", start: 8, days: 10, show_client: true, priority: "medium", description: "We write or tidy each product's description, for you to check prices and facts." },
        { title: "Product photos", start: 8, days: 10, show_client: true, priority: "medium", description: "Your photos cropped and sized the same way, so the catalogue looks even." },
      ],
    },
    {
      name: "Design",
      colour: "pink",
      items: [
        { title: "Home and product page designs", start: 6, days: 6, show_client: true, priority: "high", description: "The home page, a category page and a product page, on a phone and a laptop, for your approval." },
        { title: "Cart and checkout design", start: 10, days: 4, show_client: true, priority: "high", description: "The cart and checkout, with as few steps as possible." },
        { title: "Design approval", start: 15, days: 2, show_client: true, priority: "high", description: "You approve the designs, so the build can start." },
      ],
    },
    {
      name: "Build and test",
      colour: "orange",
      items: [
        { title: "Build the store", start: 17, days: 12, show_client: true, priority: "high", description: "Pages, catalogue, search and filters built with the approved designs." },
        { title: "Payments, delivery charges and tax", start: 22, days: 5, show_client: true, priority: "critical", description: "Checkout connected to your payment account, with your delivery areas, charges and tax settings." },
        { title: "Link stock to your records", start: 24, days: 6, show_client: true, priority: "high", description: "Stock comes from your shop or warehouse records, so the store only sells what you have." },
        { title: "Order emails and the orders screen", start: 27, days: 4, show_client: true, priority: "medium", description: "Customers get an email for each order. Your team sees and updates orders on one screen." },
        { title: "Store policies", start: 27, days: 3, show_client: true, priority: "high", description: "Your delivery, returns, refund, terms and privacy pages, written from the rules you give us." },
        { title: "Test orders and refunds", start: 31, days: 4, show_client: true, priority: "critical", description: "Test orders paid, sent and refunded from start to finish, on phones and laptops." },
        { title: "Preview for your review", start: 34, days: 5, show_client: true, priority: "high", description: "You place test orders on a private preview link and list anything to fix." },
      ],
    },
    {
      name: "Launch",
      colour: "green",
      items: [
        { title: "Final sign-off", start: 40, days: 1, show_client: true, priority: "critical", description: "You approve the store for launch." },
        { title: "Switch payments to live", start: 41, days: 1, show_client: false, priority: "critical", description: "Payments moved from test to live, then one real order placed and refunded to check." },
        { title: "Store live on your domain", start: 41, days: 1, show_client: true, priority: "critical", description: "The store goes live at your address, with forwarding from any old pages." },
        { title: "Launch-week checks", start: 41, days: 7, show_client: false, priority: "high", description: "Orders, payments, stock and emails checked every day in the first week." },
      ],
    },
    {
      name: "Training and aftercare",
      colour: "teal",
      items: [
        { title: "Training for your team", start: 43, days: 2, show_client: true, priority: "high", description: "How to add products, change prices and stock, and handle orders and refunds." },
        { title: "Quick guide", start: 43, days: 4, show_client: true, priority: "medium", description: "A short guide to everyday store tasks, for new staff too." },
        { title: "Fix anything found after launch", start: 42, days: 21, show_client: true, priority: "medium", description: "Small fixes to anything that isn't working as agreed." },
        { title: "One-month review", start: 70, days: 1, show_client: true, priority: "medium", description: "We look at the first month together: orders, carts left before paying, and what to improve." },
      ],
    },
  ],
  deliverables: [
    { title: "Categories and pages", kind: "document", stage: "Kick-off", item: "Agree the categories and pages" },
    { title: "Product descriptions", kind: "copy", stage: "Catalogue", item: "Product descriptions", description: "Every product's description, for you to check prices and facts." },
    { title: "Home and product page designs", kind: "design", stage: "Design", item: "Home and product page designs" },
    { title: "Cart and checkout design", kind: "design", stage: "Design", item: "Cart and checkout design" },
    { title: "Store policies", kind: "copy", stage: "Build and test", item: "Store policies" },
    { title: "Final store sign-off", kind: "other", stage: "Launch", item: "Final sign-off", description: "The finished store on its preview link, approved for launch." },
    { title: "Quick guide", kind: "document", stage: "Training and aftercare", item: "Quick guide" },
  ],
  requests: [
    { title: "Who approves the store", details: "The one person who checks prices and wording and approves the store, and how they'd like us to reach them.", due: 2 },
    { title: "A payment account in your company's name", details: "Open an account with the payment provider we agree, in your company's name, and tell us when it's approved. We'll help with the steps.", due: 7 },
    { title: "Your products, prices and stock", details: "The product sheet filled in: every product with its price, options and current stock.", due: 14 },
    { title: "Product photos", details: "The best photo you have of each product, as large as you have it, and any lifestyle photos.", due: 10 },
    { title: "Delivery and returns rules", details: "Where you deliver, what delivery costs, how long it takes, and your rules for returns and refunds.", due: 10 },
    { title: "Business details for orders", details: "Your company's full name, address and tax number, as they should appear on order emails and invoices.", due: 10 },
  ],
  access: [PAYMENTS, REGISTRAR, DNS, EMAIL_SETTINGS, workTools("A user on the system that holds your stock (for example your accounting software or shop system), for our team email, with read-only access where offered, so the store can read stock levels")],
};
