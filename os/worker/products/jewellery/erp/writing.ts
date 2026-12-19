// Jewellery OS: catalogue writing, similar pieces and what the stock says
// (mounted at /api/jewellery/writing/, gated by the "catalogue" module and,
// for the stock, "reports"). The "writing" AI workflow is always a draft: a
// person saves the description to the piece.
//
//   writing/words.ts     the rules' writer (no AI) and the check that a draft adds nothing to the record
//   writing/draft.ts     the AI task with its fallback, and a draft as the app shows it
//   writing/similar.ts   similar pieces for the piece page
//   writing/stock.ts     slow movers, fastest sellers and categories running low, for Reports
//   writing/settings.ts  Settings → Catalogue writing ("jewellery_writing"): emojis and the studio's hashtags
//   writing/art.ts       demo illustrations as transparent PNGs
//   writing/api.ts       back office  /api/jewellery/writing/…
//   writing/seed.ts      demo data: an illustration for each shop piece without a photo
import type { ErpModule } from "./kit.ts";
import { writingApi } from "./writing/api.ts";
import { seedWriting } from "./writing/seed.ts";
import { validateWriting, WRITING_KEY, writingSettingsOf } from "./writing/settings.ts";
export const writingModule: ErpModule = {
  id: "writing",
  api: writingApi,
  settings: [{ key: WRITING_KEY, read: writingSettingsOf, validate: (_env, v) => validateWriting(v) }],
  seed: seedWriting,
};
