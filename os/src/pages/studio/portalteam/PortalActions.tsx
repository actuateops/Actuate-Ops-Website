// The client portal's actions on a contact (on the client page): Copy
// portal link, Send portal link, View as client and Cancel access, each
// with a line saying what it does. Cancel asks first and says exactly what
// stops. Links, sending and cancelling need edit rights on Clients; View as
// client needs only to see them.
import { useState, type ReactNode } from "react";
import { formatDate } from "../../../../shared/dates.ts";
import { useCan } from "../../../app/boot.tsx";
import { ConfirmDialog } from "../../../components/Dialog.tsx";
import { Button, Explained } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { useToast } from "../../../components/Toast.tsx";
import { useApi, useRefresh } from "../../../lib/data.ts";
import { post } from "../../../lib/api.ts";
import type { ContactRef } from "../kit.ts";
import "./portalteam.css";
/** Each action with its line, in the kit's layout. */
const Action = ({ why, children }: { why: string; children: (describedBy: string) => ReactNode }) => (
  <div className="pa-action">
    <Explained why={why}>{children}</Explained>
  </div>
);
interface State {
  can_open: boolean;
  why: string | null;
  last_seen: string | null;
  last_link: { at: string; status: string } | null;
  link_days: number;
}
const firstOf = (name: string) => name.trim().split(/\s+/)[0] || name;
export function PortalActions({ contact }: { contact: ContactRef }) {
  const can = useCan();
  const toast = useToast();
  const refresh = useRefresh();
  const q = useApi<State>(`/studio/portal/contacts/${contact.id}`);
  const [busy, setBusy] = useState<"" | "copy" | "send" | "cancel">("");
  const [asking, setAsking] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const first = firstOf(contact.name);
  const edit = can("clients", "edit");
  const s = q.data;
  const run = async <T,>(what: "copy" | "send" | "cancel", fn: () => Promise<T>): Promise<T | null> => {
    setBusy(what);
    try {
      return await fn();
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work. Try again.", "error");
      return null;
    } finally {
      setBusy("");
    }
  };
  const copy = () =>
    run("copy", async () => {
      const r = await post<{ link: string; expires: string }>(`/studio/portal/contacts/${contact.id}/link`);
      try {
        await navigator.clipboard.writeText(r.link);
        setManual(null);
        toast(`Copied ${first}'s portal link. It works until ${formatDate(r.expires)}.`);
      } catch {
        setManual(r.link);
      }
    });
  const send = () =>
    run("send", async () => {
      const r = await post<{ status: string; message: string }>(`/studio/portal/contacts/${contact.id}/send`);
      toast(r.message, r.status === "skipped" ? "error" : "info");
      refresh();
    });
  const cancel = () =>
    run("cancel", async () => {
      const r = await post<{ message: string }>(`/studio/portal/contacts/${contact.id}/cancel`);
      setAsking(false);
      setManual(null);
      toast(r.message);
      refresh();
    });
  return (
    <section className="pa" aria-label={`${contact.name}'s client portal`}>
      <p className="pa__state">
        <Icon name={s?.can_open ? "key" : "alert"} />
        {!s ? "Checking the portal…" : s.can_open ? `${first} can use the client portal.${s.last_seen ? ` Last in ${formatDate(s.last_seen.slice(0, 10))}.` : " Not in it yet."}` : s.why}
      </p>
      <div className="pa__actions">
        {s?.can_open && edit && (
          <>
            <Action why={`A private link that signs ${first} in to the portal for ${s.link_days} days. Send it to ${first} only.`}>
              {(d) => (
                <Button size="small" icon="copy" busy={busy === "copy"} onClick={() => void copy()} aria-describedby={d}>
                  Copy portal link
                </Button>
              )}
            </Action>
            <Action why={`Sends ${first} the link by their chosen way of hearing from us, and logs it in the client's notifications.`}>
              {(d) => (
                <Button size="small" icon="send" busy={busy === "send"} onClick={() => void send()} aria-describedby={d}>
                  Send portal link
                </Button>
              )}
            </Action>
          </>
        )}
        <Action why={`Opens the portal exactly as ${first} sees it. Nothing can be changed there.`}>
          {(d) => (
            <a className="btn" data-variant="secondary" data-size="small" href={`/p/studio/preview/${contact.id}`} target="_blank" rel="noopener" aria-describedby={d}>
              <span className="btn__label">
                <Icon name="eye" />
                View as client
              </span>
            </a>
          )}
        </Action>
        {s?.can_open && edit && (
          <Action why={`${first}'s links and sign-ins stop working at once.`}>
            {(d) => (
              <Button size="small" variant="danger" icon="close" onClick={() => setAsking(true)} aria-describedby={d}>
                Cancel access
              </Button>
            )}
          </Action>
        )}
      </div>
      {manual && (
        <div className="pa__manual">
          <label htmlFor={`pa-${contact.id}`} className="field__label">
            Couldn't copy it here: select the link and copy it yourself
          </label>
          <input id={`pa-${contact.id}`} className="input" readOnly value={manual} onFocus={(e) => e.currentTarget.select()} />
        </div>
      )}
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        title={`Cancel ${first}'s portal access?`}
        body={
          <>
            <p>Every link we've sent {first} and every device {first} is signed in on stop working at once. {first} sees a page saying the link doesn't work any more.</p>
            <p>Nothing else changes: {first} stays a contact, and you can send a new link at any time to let them back in.</p>
          </>
        }
        confirmLabel="Cancel access now"
        cancelLabel="Keep access"
        danger
        busy={busy === "cancel"}
        onConfirm={() => void cancel()}
      />
    </section>
  );
}
