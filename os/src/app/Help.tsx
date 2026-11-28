// Help that's always one click away: what each part of the product is for,
// how WhatsApp drafts and approvals work, and what the demo is.

import { useBoot, useCan, useProduct } from "./boot.tsx";
import { Dialog } from "../components/Dialog.tsx";

const HOW: Record<string, [string, string][]> = {
  dental: [
    ["Booking on WhatsApp", "When a patient asks for a time, the assistant offers two free slots with the right dentist. The front desk approves the reply in Needs a person; when the patient picks one, the booking is drafted the same way. Anything about pain, swelling or money always waits for a person."],
    ["The day", "Today lists every appointment. Mark patients as they arrive, go into the chair and finish; finishing sets their last visit and next recall."],
    ["Bills", "Open a patient, choose Bill, and a draft invoice is made from the treatments done. Issue it to number it, take payment by UPI, cash or card, and send the receipt link on WhatsApp."],
    ["Reminders and recalls", "Reminders go at 6 pm for the next day; recalls at 11 am when a check-up is due. In Settings, choose whether they go on their own or wait for approval."],
  ],
  ca: [
    ["Documents", "Clients send bills on WhatsApp or through their upload link. Each one is read, its GSTIN and sums are checked, and anything that fails a check waits in Documents for a person."],
    ["Compliance calendar", "Due dates for every client and service are added three months ahead. A partner signs each return off before it's marked filed."],
    ["GST month-end", "Pick a client and month to see the purchase and sales registers, upload GSTR-2B from the portal to match them, and export accepted bills to Tally."],
    ["Notices", "Paste a notice's text to get a summary with the demand, the reply date and next steps. A person always writes the reply."],
  ],
  events: [
    ["Enquiries", "New enquiries from WhatsApp and the website land in Enquiries with the date, guests, city and budget pulled out. The first reply is drafted for approval."],
    ["Proposals", "Build a proposal from your price list; it shows your margin but the customer only sees prices. They accept online, and the payment milestones become draft invoices."],
    ["Guests and check-in", "Import the guest list, send invitations on WhatsApp with each guest's pass, and RSVPs are recorded as guests reply. On the day, scan passes or search names in Check-in."],
    ["Money", "Each event shows what the customer has paid, what's owed to vendors and the margin."],
  ],
};

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const boot = useBoot();
  const p = useProduct();
  const can = useCan();
  return (
    <Dialog open onClose={onClose} title={`How ${p.name} works`} size="medium">
      <div className="help-body">
        <section>
          <h3>Needs a person</h3>
          <p>Everything waiting for someone is in one list: replies drafted on WhatsApp, urgent messages, checks that failed. Approve sends a draft as it is (or as you edit it) and does what it says, like booking the slot. Dismiss throws it away.</p>
        </section>
        {(HOW[boot.product] ?? []).map(([h, t]) => (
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
