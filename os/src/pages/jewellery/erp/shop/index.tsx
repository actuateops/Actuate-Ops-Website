// Jewellery OS's online shop in the app: the buyer's order page (public, from
// OrderView.tsx, owned by the shop website build) and the back office's
// online orders: the list with its Returns tab (/shop), one order
// (/shop/:id), Settings → Online shop, exports, help and where its records
// open. Every back-office page needs "shop" (Owner, Sales, Accounts).
import { lazy } from "react";
import { page } from "../../../../app/page.tsx";
import type { ErpUi } from "../kit.ts";
import { guarded } from "../../guard.tsx";

const ShopOrderView = lazy(() => import("./OrderView.tsx").then((m) => ({ default: m.ShopOrderView })));
const ShopPage = lazy(() => import("./ShopPage.tsx").then((m) => ({ default: m.ShopPage })));
const ShopOrderPage = lazy(() => import("./ShopOrder.tsx").then((m) => ({ default: m.ShopOrderPage })));
const ShopSettingsTab = lazy(() => import("./ShopSettingsTab.tsx").then((m) => ({ default: m.ShopSettingsTab })));

export const shopUi: ErpUi = {
  id: "shop",
  routes: [
    { path: "shop", element: guarded("shop", <ShopPage />) },
    { path: "shop/:id", element: guarded("shop", <ShopOrderPage />) },
  ],
  settingsTabs: [{ id: "shop", label: "Online shop", panel: (d) => page(<ShopSettingsTab d={d} />) }],
  exports: [
    ["shoporder", "Online orders"],
    ["returnreq", "Returns and exchanges"],
  ],
  help: [
    ["How online orders work", "Customers buy pieces on the website at today's price, worked out by the same calculator as the store, and pay online. Each order shows in Online orders. Pack it once it's paid, then mark it shipped with the courier and tracking number, or ready to collect at the store. Mark it delivered or collected when it's in their hands: the pieces are sold that day. The customer gets a WhatsApp message at each step."],
    ["Holds while a buyer pays", "A piece in someone's checkout is held for them, so no one else can buy it, for the minutes set in Settings, Online shop (15 is usual). If they haven't paid in time, the order is cancelled and the piece goes back on sale. A piece on the way between stores can't be bought online until it's received."],
    ["Payments and the bill", "With Razorpay connected (its keys are set by Actuate Ops, never typed in the app), the website takes real payments; without it, buyers see a clearly marked test step and no money moves. When the payment comes in, the bill is made and issued with the PAN check above ₹2 lakh, the payment is recorded on it, and the order moves to Paid. A second payment for the same order is flagged in Needs a person for a refund."],
    ["Returns and exchanges", "Customers ask for a return or exchange on their own page within the windows set in Settings, Online shop, counted from delivery or collection, with their reason and up to three photos. Open the request in Online orders, Returns: approve it with a note on how to send it back, or decline it saying why. Mark it received when the pieces are back and checked: they go back in stock."],
    ["Refunds", "Send refunds from Razorpay's dashboard or by bank transfer, then record them here with the reference: on a cancelled order with Record the refund, on a returned piece from the request. The customer is told on WhatsApp. An issued bill with payments stays as it is, so give the customer a credit note for the refund in your accounts."],
  ],
  links: {
    shoporder: (id) => `/shop/${id}`,
    returnreq: (id) => `/shop?tab=returns&open=${id}`,
  },
  publicRoutes: [{ path: "/p/shop/:token", element: page(<ShopOrderView />) }],
};
