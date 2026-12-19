// Jewellery OS's campaigns and loyalty in the app: the page with its
// Campaigns and Loyalty tabs (/campaigns, ?tab=loyalty), one campaign
// (/campaigns/:id), Settings → Loyalty, exports, help and where its records
// open. Every page needs "marketing": Owner and Accounts change things,
// Sales may look. The points cards on a customer and a bill are in
// Points.tsx, shown by Customers.tsx and Bills.tsx.
import { lazy } from "react";
import { page } from "../../../../app/page.tsx";
import type { ErpUi } from "../kit.ts";
import { guarded } from "../../guard.tsx";

const CampaignsPage = lazy(() => import("./CampaignsPage.tsx").then((m) => ({ default: m.CampaignsPage })));
const CampaignPage = lazy(() => import("./CampaignPage.tsx").then((m) => ({ default: m.CampaignPage })));
const LoyaltySettingsTab = lazy(() => import("./LoyaltySettingsTab.tsx").then((m) => ({ default: m.LoyaltySettingsTab })));

export const marketingUi: ErpUi = {
  id: "marketing",
  routes: [
    { path: "campaigns", element: guarded("marketing", <CampaignsPage />) },
    { path: "campaigns/:id", element: guarded("marketing", <CampaignPage />) },
  ],
  settingsTabs: [{ id: "loyalty", label: "Loyalty", panel: (d) => page(<LoyaltySettingsTab d={d} />) }],
  exports: [
    ["campaign", "Campaigns"],
    ["points", "Loyalty points"],
  ],
  help: [
    ["Who gets a campaign", "Only customers who said yes to offers on WhatsApp (tick it on their record, under Offers and loyalty points), who have a mobile number and haven't replied STOP. Choose a group: everyone who said yes, birthdays or anniversaries this month, bridal enquiries, savings plan members, customers who haven't bought in a year, those who've bought ₹1 lakh or more this financial year, or those with points to use. The campaign's page shows how many it reaches now and five of their names."],
    ["Writing and sending a campaign", "Campaigns, New campaign: name it, choose who gets it, write a sentence or two and choose a link (the online shop, booking a consultation, or each customer's own page). The phone beside it shows exactly what goes out: Hello and their first name, your words, the link, the studio's name and \"Reply STOP to stop offers\". Save it as a draft, then on its page press Send to N customers now, or schedule it for a day: it goes at 10 am."],
    ["Campaigns and Needs a person", "Settings, AI and WhatsApp, Campaigns decides what happens when you send. Within limits, the messages go straight away. Assisted, they're made as one batch in Needs a person and go when someone approves it there. Shadow, nothing goes, so sending is refused. Nothing is ever sent without a person pressing send."],
    ["STOP and START", "A customer who replies STOP (or \"stop offers\") gets no more campaigns from that moment, and their record's offers switch is turned off within the hour. If they write START, they can be added again by ticking the switch on their record."],
    ["Replies", "A campaign's page counts the customers who wrote back within 7 days of it going, each with a link to their WhatsApp conversation."],
    ["How points are earned", "When a bill is paid in full, the customer earns points on its making charges and stones (or its whole value, if Settings, Loyalty says so), before GST: 1 point for each ₹100 is usual. A bill earns once. If a payment is removed or the bill is cancelled, the points are taken back."],
    ["Using points on a bill", "On the bill, press Use points and enter how many. They're checked against the customer's balance and the most of a bill points can pay (10% is usual), and recorded as a payment with a receipt. Cash limits don't apply to points. Removing that payment gives the points back."],
    ["Adjusting and expiry", "Owner and accounts can add or take away points with Adjust points, on the Loyalty tab or the customer's page, with a note saying why. Points not used within the months in Settings, Loyalty (24 is usual) expire on the 1st of the month, oldest first. A balance is always the sum of its rows, and the customer sees it on their own page."],
  ],
  links: {
    campaign: (id) => `/campaigns/${id}`,
    points: () => "/campaigns?tab=loyalty",
  },
};
