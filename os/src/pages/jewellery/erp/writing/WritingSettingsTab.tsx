// Settings → Catalogue writing (key "jewellery_writing"): whether Instagram
// captions may have an emoji, and the studio's own hashtags (up to two).
import { useState } from "react";
import { Button, Note } from "../../../../components/ui.tsx";
import { Section, Text, Toggle, useSaveSetting, type SettingsData } from "../../../shared/settings-kit.tsx";
import "../../jewellery.css";

interface WritingSettings {
  emojis: boolean;
  hashtags: string[];
}

export function WritingSettingsTab({ d }: { d: SettingsData }) {
  const initial = d.jewellery_writing as WritingSettings | null | undefined;
  if (!initial) return <Note tone="warn">The catalogue writing settings couldn't be read. Reload the page.</Note>;
  return <WritingForm initial={initial} />;
}

function WritingForm({ initial }: { initial: WritingSettings }) {
  const [emojis, setEmojis] = useState(initial.emojis);
  const [tags, setTags] = useState(initial.hashtags.join(" "));
  const save = useSaveSetting("jewellery_writing");
  return (
    <div className="jw-stack">
      <Section title="Catalogue writing" sub="How the drafts on a piece's page are written: its website description, Instagram caption and Hindi description, all from the piece's details. They're drafts: nothing is saved to a piece until someone presses Save to the piece.">
        <Toggle label="Allow one emoji in Instagram captions" checked={emojis} onChange={setEmojis} hint="Off, captions have no emojis." />
        <Text label="The studio's own hashtags" value={tags} onChange={setTags} placeholder="#KanakJewellery" hint="Up to two, added to every caption. Leave it empty for one from the studio's short name and one from its city." />
      </Section>
      <div className="jw-actions">
        <Button variant="primary" busy={save.pending} onClick={() => void save.save({ emojis, hashtags: tags.split(/[\s,]+/).filter(Boolean) }, "Writing settings saved")}>
          Save the writing settings
        </Button>
      </div>
    </div>
  );
}
