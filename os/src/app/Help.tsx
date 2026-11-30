// Help that's always one click away: what each part of the product is for,
// how WhatsApp drafts and approvals work, and what the demo is. Each
// product's own sections come from its entry (src/pages/<id>/product.tsx).

import { useBoot, useCan, useProduct, useUi } from "./boot.tsx";
import { Dialog } from "../components/Dialog.tsx";

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const boot = useBoot();
  const p = useProduct();
  const can = useCan();
  const ui = useUi();
  return (
    <Dialog open onClose={onClose} title={`How ${p.name} works`} size="medium">
      <div className="help-body">
        <section>
          <h3>Needs a person</h3>
          <p>Everything waiting for someone is in one list: replies drafted on WhatsApp, urgent messages, checks that failed. Approve sends a draft as it is (or as you edit it) and does what it says, like booking the slot. Dismiss throws it away.</p>
        </section>
        {ui.help.map(([h, t]) => (
          <section key={h}>
            <h3>{h}</h3>
            <p>{t}</p>
          </section>
        ))}
        <section>
          <h3>How much AI does on its own</h3>
          <p>
            Each workflow has a mode in Settings: <strong>Shadow</strong> (it drafts, nothing is sent), <strong>Assisted</strong> (a person approves each draft) and <strong>Within limits</strong> (routine cases go on their own). {boot.ai.live ? "AI models are on for this install." : "AI models are off on this install, so built-in rules read messages and documents; they handle the clear cases and leave the rest to a person."}
          </p>
        </section>
        {!boot.whatsapp.connected && can("messages") && (
          <section>
            <h3>Trying WhatsApp</h3>
            <p>WhatsApp isn't connected yet, so the inbox has a simulator: write a message as a {p.customer.one} would, and see what the assistant drafts.</p>
          </section>
        )}
        <section>
          <h3>Keyboard</h3>
          <p>
            <kbd>⌘K</kbd> or <kbd>Ctrl K</kbd> opens search from anywhere. <kbd>Esc</kbd> closes dialogs.
          </p>
        </section>
      </div>
    </Dialog>
  );
}
