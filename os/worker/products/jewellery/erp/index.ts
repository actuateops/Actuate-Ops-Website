// Jewellery OS's ERP modules on the server, in the order their demo data is
// made (stores first: the others put records in them).
import type { ErpModule } from "./kit.ts";
import { branchesModule } from "./branches.ts";
import { shopModule } from "./shop.ts";
import { purchasesModule } from "./purchases.ts";
import { stocktakeModule } from "./stocktake.ts";
import { ledgerModule } from "./ledger.ts";
import { marketingModule } from "./marketing.ts";
import { writingModule } from "./writing.ts";

export const ERP_MODULES: ErpModule[] = [branchesModule, shopModule, purchasesModule, stocktakeModule, ledgerModule, marketingModule, writingModule];
