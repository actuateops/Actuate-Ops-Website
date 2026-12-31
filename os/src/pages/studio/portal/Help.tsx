// "How this portal works": what's here, how to reach us, who can see it,
// and how signing in works. Every fact comes from the install (the
// agency's name and contact details, the client's account manager, who
// has access, how long links last).
import { phone } from "../../../../shared/format.ts";
import { Dialog } from "../../../components/Dialog.tsx";
import { Button } from "../../../components/ui.tsx";
import { usePortal } from "./api.ts";
export function HelpPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me } = usePortal();
  const others = me.people.filter((p) => p.id !== me.contact.id).map((p) => p.name);
  const reach = [me.agency.email && `email ${me.agency.email}`, me.agency.phone && `call ${phone(me.agency.phone)}`].filter(Boolean).join(" or ");
  return (
    <Dialog open={open} onClose={onClose} title="How this portal works" description={`Your private window onto the work ${me.agency.name} is doing for ${me.client.name}.`}>
      <div className="dialog__body pt-help">
        <section>
          <h3>What's here</h3>
          <ul>
            <li>
              <strong>Home</strong> shows what needs you first, each with its date and a button, then your projects and our latest updates.
            </li>
            <li>
              <strong>Projects</strong> shows each project's stages and the steps we've shared with you, with their status and dates. A project's progress counts all its work, including steps we handle behind the scenes.
            </li>
          </ul>
        </section>
        <section>
          <h3>Talking to us</h3>
          <p>
            {me.manager ? `${me.manager} is your account manager. ` : ""}
            To ask us anything, reply to any message from us{reach ? `, or ${reach}` : ""}.
          </p>
        </section>
        <section>
          <h3>Who can see it</h3>
          <p>
            Only the people at {me.client.name} we've invited can open this portal{others.length ? `: you and ${others.join(", ")}` : ""}. Each person has their own link, and we can stop any link at once.
          </p>
        </section>
        <section>
          <h3>Signing in</h3>
          <p>
            Your link signs you in on the device you open it on, for {me.days.session} days; a new link works for {me.days.link} days. Please don't forward it: it's yours alone. On a shared computer, use Sign out when you're done. If your link stops working, ask for a new one by email from the sign-in page.
          </p>
        </section>
      </div>
      <div className="dialog__actions">
        <Button variant="primary" onClick={onClose}>
          Got it
        </Button>
      </div>
    </Dialog>
  );
}
