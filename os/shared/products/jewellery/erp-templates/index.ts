// Every ERP module's WhatsApp messages, added to the studio's own.
import type { Template } from "../../kit.ts";
import { SHOP_TEMPLATES } from "./shop.ts";
import { BRANCHES_TEMPLATES } from "./branches.ts";
import { PURCHASES_TEMPLATES } from "./purchases.ts";
import { STOCKTAKE_TEMPLATES } from "./stocktake.ts";
import { LEDGER_TEMPLATES } from "./ledger.ts";
import { MARKETING_TEMPLATES } from "./marketing.ts";
import { WRITING_TEMPLATES } from "./writing.ts";

export const ERP_TEMPLATES: Template[] = [...SHOP_TEMPLATES, ...BRANCHES_TEMPLATES, ...PURCHASES_TEMPLATES, ...STOCKTAKE_TEMPLATES, ...LEDGER_TEMPLATES, ...MARKETING_TEMPLATES, ...WRITING_TEMPLATES];
