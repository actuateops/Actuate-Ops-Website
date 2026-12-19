// The writing module's demo data, made after the online shop's: an
// illustration for each piece on the online shop that has no photo yet,
// saved as the piece's main photo the way the Photos card does (a file on
// the piece, and its id in `photo`), named "illustration-…png" so it's
// never taken for a photo of the real piece. It gives the demo shop its
// pictures and "Try it on" something to lay over a photo. Existing records
// change only in that empty `photo`.
import { listAll, updateRec } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import { saveFile } from "../../../../files.ts";
import type { Piece } from "../../core.ts";
import { illustrationName, pieceIllustration } from "./art.ts";

const OWNER = "u_demo_owner";

export async function seedWriting(env: Env): Promise<void> {
  if (!env.FILES) return;
  const pieces = await listAll<Piece & { on_shop?: boolean }>(env.DB, "piece", { limit: 2000 });
  for (const p of pieces.filter((x) => x.data.on_shop === true && !x.data.photo).sort((a, b) => a.data.tag.localeCompare(b.data.tag))) {
    const bytes = await pieceIllustration({ category: p.data.category, name: p.data.name, purity: p.data.purity, stone: p.data.stones?.[0]?.type ?? null });
    const f = await saveFile(env, { name: illustrationName(p.data.name), type: "image/png", bytes, entity: "piece", entity_id: p.id, by: OWNER });
    await updateRec(env.DB, "piece", p.id, { photo: f.id }, { quiet: true });
  }
}
