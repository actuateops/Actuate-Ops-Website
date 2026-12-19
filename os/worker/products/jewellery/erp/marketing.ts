// Jewellery OS: campaigns and loyalty points (module "marketing").
// WhatsApp campaigns to customers who said yes to offers, chosen by a
// segment (birthdays, anniversaries, bridal enquiries, savings plans, last
// visit, big buyers, points to use), sent by a person through the shared
// pipeline under the "campaigns" workflow, with replies counted from the
// inbox and STOP honoured. Loyalty points are earned once when a bill is
// paid in full, used as a way of paying on a bill within a cap, adjusted
// by hand with a note, and expire after the months set.
//
// The parts:
//   marketing/settings.ts   Settings → Loyalty ("jewellery_loyalty")
//   marketing/points.ts     the points rows, the balance, earning, using, adjusting, expiry
//   marketing/audience.ts   segments, who said yes, STOP
//   marketing/campaigns.ts  drafts, scheduling, sending, replies
//   marketing/api.ts        back office      /api/jewellery/marketing/…
//   marketing/me.ts         customer's page  /api/public/me/:token/jewellery/marketing/points
//   marketing/hooks.ts      generic writes to campaigns and points, and removed payments
//   marketing/seed.ts       demo data
//
// money.ts calls points.ts for every bill payment (pointsPaymentRule), at
// delivery of an order and on a bill's view, so points stay right however
// a bill is paid.
import type { ErpModule } from "./kit.ts";
import { marketingApi } from "./marketing/api.ts";
import { stopOffers } from "./marketing/audience.ts";
import { countReplies, SEND_HOUR, sendScheduled } from "./marketing/campaigns.ts";
import { marketingHooks } from "./marketing/hooks.ts";
import { marketingMe } from "./marketing/me.ts";
import { expirePoints, syncRecent } from "./marketing/points.ts";
import { seedMarketing } from "./marketing/seed.ts";
import { LOYALTY_KEY, loyaltyOf, marketingOn, validateLoyalty } from "./marketing/settings.ts";
import type { Env } from "../../../env.ts";

/** Jobs do nothing while the module is switched off. */
const whenOn = (run: (env: Env) => Promise<number>) => async (env: Env) => ((await marketingOn(env)) ? run(env) : 0);

export const marketingModule: ErpModule = {
  id: "marketing",
  api: marketingApi,
  me: marketingMe,
  jobs: [
    { id: "campaigns_send", label: "Send scheduled campaigns", when: "Every day at 10 am, on the day each is scheduled", due: (now) => now.hour === SEND_HOUR, run: whenOn(sendScheduled) },
    { id: "campaigns_replies", label: "Count replies to campaigns", when: "Every day at 8 pm", due: (now) => now.hour === 20, run: whenOn(countReplies) },
    { id: "offers_stop", label: "Switch off offers for customers who replied STOP", when: "Every hour", due: () => true, run: whenOn((env) => stopOffers(env)) },
    { id: "points_sync", label: "Loyalty points on bills paid or changed lately", when: "Every hour", due: () => true, run: whenOn(syncRecent) },
    { id: "points_expire", label: "Expire unused loyalty points", when: "On the 1st of each month at 6 am", due: (now) => now.date.slice(8, 10) === "01" && now.hour === 6, run: whenOn(expirePoints) },
  ],
  hooks: marketingHooks,
  settings: [{ key: LOYALTY_KEY, read: loyaltyOf, validate: validateLoyalty }],
  seed: seedMarketing,
};
