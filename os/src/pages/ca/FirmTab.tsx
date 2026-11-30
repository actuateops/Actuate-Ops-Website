// CA OS's Settings tab: partner sign-off and the Tally ledger names.

import { useState } from "react";
import type { TallyLedgers } from "../../../shared/tally.ts";
import { Button } from "../../components/ui.tsx";
import { Section, Text, Toggle, useSaveSetting, type SettingsData } from "../shared/settings-kit.tsx";

export function FirmTab({ d }: { d: SettingsData }) {
  const [firm, setFirm] = useState(d.firm as { signoff: boolean });
  const [ledgers, setLedgers] = useState(d.tally as TallyLedgers);
  const sf = useSaveSetting("firm");
  const st = useSaveSetting("tally");
  const LABELS: Record<keyof TallyLedgers, string> = { purchase: "Purchases", sales: "Sales", inputCgst: "Input CGST", inputSgst: "Input SGST", inputIgst: "Input IGST", outputCgst: "Output CGST", outputSgst: "Output SGST", outputIgst: "Output IGST", cess: "Cess" };
  return (
    <>
      <Section title="Partner sign-off" sub="How returns move to Filed.">
        <Toggle label="A partner signs off each return before it's marked filed" checked={firm.signoff} onChange={(v) => setFirm({ signoff: v })} hint="Staff move a return to For partner review; a partner signs it off; then anyone can mark it filed with the ARN." />
        <div className="form-actions">
          <Button variant="primary" busy={sf.pending} onClick={() => void sf.save(firm)}>
            Save
          </Button>
        </div>
      </Section>
      <Section title="Tally ledger names" sub="The Tally export uses these ledger names. They must match the ledgers in the client's Tally company; party ledgers are created if they're missing.">
        <div className="form-grid">
          {(Object.keys(LABELS) as (keyof TallyLedgers)[]).map((k) => (
            <Text key={k} label={LABELS[k]} value={ledgers[k]} onChange={(v) => setLedgers({ ...ledgers, [k]: v })} />
          ))}
        </div>
        <div className="form-actions">
          <Button variant="primary" busy={st.pending} onClick={() => void st.save(ledgers, "Ledger names saved")}>
            Save ledger names
          </Button>
        </div>
      </Section>
    </>
  );
}
