// Jewellery OS's accounts and GST in the app: one page, /accounts, with
// tabs for the day book, the cash close (?tab=close), the metal ledger
// (?tab=metal), the GST summary (?tab=gst) and the exports (?tab=export).
// Needs "ledger": Owner and Accounts.
import { lazy } from "react";
import type { ErpUi } from "../kit.ts";
import { guarded } from "../../guard.tsx";
const Accounts = lazy(() => import("./Accounts.tsx").then((m) => ({ default: m.Accounts })));
export const ledgerUi: ErpUi = {
  id: "ledger",
  routes: [{ path: "accounts", element: guarded("ledger", <Accounts />) }],
  exports: [["dayclose", "Day's closes"]],
  help: [
    ["Day book", "Accounts and GST, Day book, lists every payment in and out for the dates you choose: bills by way of paying, savings plan instalments, supplier payments, labour paid to craftsmen and online refunds, with a running total. Old gold and savings plans used on a bill are shown but not added to the money, as no new money came in. Filter by store and kind, and download it as a CSV."],
    ["Closing the day's cash", "At closing, open Accounts and GST, Cash close. The cash at the start is the last close's count; the cash taken and paid out come from the day's records, and you add anything else paid from the drawer. Count the cash and enter it: the difference is kept with who closed the day. More than ₹500 either way needs a note and goes to Needs a person. Each store closes once a day."],
    ["The metal ledger", "Accounts and GST, Metal, shows grams in and out by purity: bullion and old gold in, metal issued to and back from craftsmen, pieces bought, tagged and sold. Weights are as weighed at their purity; the pure gold figures are the fine metal in them. Opening is everything recorded before the first day, so opening plus in, less out, is the closing."],
    ["GST for your accountant", "Accounts and GST, GST, adds up the month's issued bills by HSN (3% on jewellery, 5% on job work on a customer's metal), B2B and B2C, online refunds and the input GST on received purchases. It's a summary to give your accountant for GSTR-1 and GSTR-3B, not a filing. The Export tab has the spreadsheets and Tally import files."],
  ],
  links: {
    dayclose: () => "/accounts?tab=close",
  },
};
