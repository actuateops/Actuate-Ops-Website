// Jewellery OS: accounts and GST (module "ledger"). The day book (every
// money movement for a date range and store, with running totals), the
// cash close at the end of each day (expected cash from the records, the
// team's count, the difference kept, more than ₹500 to "Needs a person"),
// the metal ledger in grams by purity, and the month's GST summary with the
// exports for the studio's accountant. Owner and Accounts only.
//
//   ledger/daybook.ts  the day book's entries from bills, plans, purchases, job work and refunds
//   ledger/close.ts    the cash close: its sums, the one-a-day rule, the alert
//   ledger/metal.ts    the metal ledger, craftsmen's and suppliers' metal
//   ledger/gst.ts      the GST summary, CSVs and Tally vouchers
//   ledger/api.ts      back office  /api/jewellery/ledger/…
//   ledger/hooks.ts    generic writes to the day's closes
//   ledger/seed.ts     demo data
// The pure sums are in shared/products/jewellery/ledger.ts.
import type { ErpModule } from "./kit.ts";
import { ledgerApi } from "./ledger/api.ts";
import { ledgerHooks } from "./ledger/hooks.ts";
import { seedLedger } from "./ledger/seed.ts";

export const ledgerModule: ErpModule = {
  id: "ledger",
  api: ledgerApi,
  hooks: ledgerHooks,
  seed: seedLedger,
};
