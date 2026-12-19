// Jewellery OS's "writing" ERP module in the app. It has no pages of its
// own: its parts sit on the pages they belong to (parts.tsx): "Write the
// description" and "Similar pieces" on a piece's page, "Pieces without a
// description" with its review list on the catalogue, and "What the stock
// says" on Reports. Plus Settings → Catalogue writing.
import { page } from "../../../../app/page.tsx";
import type { ErpUi } from "../kit.ts";
import { WritingSettingsTab } from "./WritingSettingsTab.tsx";

export const writingUi: ErpUi = {
  id: "writing",
  settingsTabs: [{ id: "writing", label: "Catalogue writing", panel: (d) => page(<WritingSettingsTab d={d} />) }],
  help: [
    ["Writing a piece's description", "On a piece's page, Write the description drafts its website description (60 to 90 words), an Instagram caption with hashtags, and the description in Hindi, from the piece's own details: metal and purity, weights, stones, the kind of work, occasions, and its HUID and certificate when it has them. It never writes a price. Read the draft, change anything, and press Save to the piece: only then does it show on the piece and the website. Copy the caption to paste into Instagram; captions aren't kept. Write again gives another wording."],
    ["Pieces without a description", "The catalogue counts the pieces for sale with no description. Write descriptions for these opens them one at a time: save each draft or skip it. Nothing is saved in bulk."],
    ["When AI is on", "With AI switched on, the drafts come from a model given only the piece's details. Each one is checked: if it adds a number, stone, metal or claim that isn't on the record, or a price, the draft is written from the piece's details instead, and the panel says so."],
    ["Similar pieces and the stock", "A piece's page lists similar pieces for sale, with why each is similar. Reports has What the stock says: kinds running low against the last 90 days' sales, what sold fastest by kind and weight, and pieces in stock over 180 days."],
  ],
  aiTasks: { "jewellery.writing": "Writing catalogue descriptions and captions" },
};
