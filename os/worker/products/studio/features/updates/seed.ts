// Demo updates: a short team discussion on Saffron Table's website item
// "Menus and opening hours for each outlet" (fixed ids, so a reset gives
// the same records). Made-up words about a made-up client.
import { audit, createRec, getRec, withNames } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import { studioDef, type Item } from "../../core.ts";
import { DEMO_TEAM } from "../../seed.ts";
const ITEM = "ite_demo_saffron_web_2_1";
const THREAD = "thr_demo_saffron_web_2_1";
export async function seedUpdates(env: Env): Promise<void> {
  const item = await getRec<Item>(env.DB, ITEM, "item");
  if (!item || (await getRec(env.DB, THREAD, "thread"))) return;
  const thread = await withNames(env.DB, studioDef("thread"), { client_id: (await getRec<{ client_id: string }>(env.DB, item.data.project_id, "project"))?.data.client_id, project_id: item.data.project_id, item_id: ITEM, subject: item.data.title, kind: "item", channel: "portal", status: "open" });
  await createRec(env.DB, "thread", thread, { id: THREAD, quiet: true });
  const posts = [
    { id: "pos_demo_saffron_web_2_1_a", by: "manager", name: "Riya Sharma", mentions: [DEMO_TEAM.member], body: "@Kabir Rao the menus for two of the outlets came in by email this morning. I've asked for the other two again and said we need them by Friday." },
    { id: "pos_demo_saffron_web_2_1_b", by: "member", name: "Kabir Rao", mentions: [], body: "Thanks. I've put the two menus into the draft pages, so only the other outlets' menus and opening hours are left." },
  ] as const;
  for (const p of posts) {
    const user = DEMO_TEAM[p.by];
    await createRec(env.DB, "post", { thread_id: THREAD, body: p.body, author_kind: "team", author_id: user, author_name: p.name, internal: true, files: [], mentions: [...p.mentions] }, { id: p.id, user, quiet: true });
    await audit(env.DB, user, "post", "item", ITEM, `${item.data.title}: posted an update${p.mentions.length ? ", mentioning Kabir Rao" : ""}`);
  }
}
