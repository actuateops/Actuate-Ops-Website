// Jewellery OS's ERP modules in the app.
import type { ErpUi } from "./kit.ts";
import { shopUi } from "./shop/index.tsx";
import { branchesUi } from "./branches/index.tsx";
import { purchasesUi } from "./purchases/index.tsx";
import { stocktakeUi } from "./stocktake/index.tsx";
import { ledgerUi } from "./ledger/index.tsx";
import { marketingUi } from "./marketing/index.tsx";
import { writingUi } from "./writing/index.tsx";

export const ERP_UI: ErpUi[] = [shopUi, branchesUi, purchasesUi, stocktakeUi, ledgerUi, marketingUi, writingUi];
