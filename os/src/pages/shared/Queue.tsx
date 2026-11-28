// "Needs a person": one list of everything waiting for someone. A drafted
// reply shows what was said, the draft, and what approving will do (book the
// slot, record the RSVP), so nobody approves blind.

import { useState } from "react";
import { Link } from "react-router";
import type { QueueItem } from "../../../shared/api.ts";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { phone } from "../../../shared/format.ts";
import { post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { linkTo } from "../../app/links.ts";
import { useBoot, useCan, useProduct } from "../../app/boot.tsx";
import { Badge, Button, Empty, ErrorNote, Loading, PageHead, Segmented } from "../../components/ui.tsx";
import { useToast } from "../../components/Toast.tsx";

interface Item extends QueueItem {
  draft: string | null;
  draft_status: string | null;
  conv_name: string | null;
  conv_phone: string | null;
  batch: { count: number; preview: { name: string; body: string }[] } | null;
}

const KIND: Record<string, { label: string; tone: "bad" | "brand" | "info" | "warn" | "neutral" }> = {
  urgent: { label: "Urgent", tone: "bad" },
  reply: { label: "Reply to approve", tone: "brand" },
  batch: { label: "Messages to send", tone: "info" },
  follow_up: { label: "Follow-up", tone: "warn" },
  info: { label: "For your information", tone: "neutral" },
};

/** What approving will do, in plain words. */
function consequence(action: Record<string, unknown> | null | undefined): string {
  if (!action) return "Approving sends the reply as it is. Edit it first if you'd like to change the wording.";
  const slot = action.slot as { start: string } | undefined;
  const when = (s: string) => `${formatDate(s.slice(0, 10), { weekday: true, noYear: true })} at ${formatTime(s)}`;
  switch (action.type) {
    case "offer": {
      const offer = (action.offer as { start: string }[] | undefined) ?? [];
      return `Approving sends ${offer.length === 1 ? "this time" : "these times"} (${offer.map((s) => when(s.start)).join(" or ")}). Nothing is booked yet: when they pick one, the booking is drafted here.`;
    }
    case "book":
      return slot ? `Approving books ${when(slot.start)} and sends the confirmation.` : "Approving books the appointment.";
    case "move":
      return slot ? `Approving moves the appointment to ${when(slot.start)} and tells them.` : "Approving moves the appointment.";
    case "cancel":
      return "Approving cancels the appointment and tells them.";
    case "confirm":
      return "Approving marks the appointment as confirmed and thanks them.";
    case "rsvp":
      return `Approving records their RSVP as ${action.answer === "yes" ? "coming" : action.answer === "no" ? "not coming" : "a maybe"}${typeof action.pax === "number" ? ` (${action.pax})` : ""} and replies.`;
    default:
      return "Approving sends the reply.";
  }
}

function ago(iso: string): string {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  return formatDate(new Date(iso).toISOString().slice(0, 10), { noYear: true });
}

export function Queue() {
  const [view, setView] = useState<"open" | "done">("open");
  const q = useApi<{ items: Item[]; open: number; urgent: number }>(`/queue${view === "done" ? "?status=done" : ""}`, { refetchInterval: 15_000 });
  const p = useProduct();
  return (
    <>
      <PageHead
        title="Needs a person"
        sub={`Everything waiting for someone: replies drafted on WhatsApp, urgent messages from ${p.customer.many}, and things to check. Approving a reply sends it and does what it says.`}
      />
      <Segmented
        label="Show"
        value={view}
        onChange={setView}
        options={[
          { value: "open", label: "Waiting", count: view === "open" ? q.data?.open : undefined },
          { value: "done", label: "Done recently" },
        ]}
      />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : !q.data!.items.length ? (
        view === "open" ? (
          <Empty icon="check" title="Nothing is waiting">
            <p>New WhatsApp replies to approve and anything urgent will appear here.</p>
          </Empty>
        ) : (
          <Empty title="Nothing done yet" />
        )
      ) : (
        <div className="stack">{q.data!.items.map((i) => (view === "open" ? <Open key={i.id} item={i} /> : <Done key={i.id} item={i} />))}</div>
      )}
    </>
  );
}

function Open({ item }: { item: Item }) {
  const can = useCan();
  const boot = useBoot();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.draft ?? "");
  const approve = useAction((t: string | null) => post(`/queue/${item.id}/approve`, t === null ? {} : { text: t }));
  const dismiss = useAction(() => post(`/queue/${item.id}/dismiss`));
  const done = useAction(() => post(`/queue/${item.id}/done`));
  const kind = KIND[item.urgent && item.kind === "reply" ? "urgent" : item.kind] ?? KIND.info!;
  const record = linkTo(item.entity, item.entity_id);
  const who = item.conv_name || (item.conv_phone ? phone(item.conv_phone) : null);
  const action = (item.payload?.action as Record<string, unknown> | null) ?? null;
  const edit = can("queue", "edit");
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
    } catch (err) {
      toast(err instanceof Error ? err.message : "That didn't work.", "error");
    }
  };
  return (
    <article className="qitem" data-urgent={item.urgent ? true : undefined} aria-labelledby={`q-${item.id}`}>
      <div className="qitem__head">
        <div>
          <p className="qitem__title" id={`q-${item.id}`}>
            {item.title}
          </p>
          <p className="muted small">
            {who && <>{who} · </>}
            {ago(item.created_at)}
          </p>
        </div>
        <Badge tone={kind.tone}>{kind.label}</Badge>
      </div>

      {item.kind === "reply" && item.detail && item.detail !== item.draft && (
        <div>
          <p className="qitem__label">They wrote</p>
          <p className="qitem__said">{item.detail}</p>
        </div>
      )}
      {item.kind !== "reply" && item.kind !== "batch" && item.detail && <p>{item.detail}</p>}

      {item.kind === "reply" && item.draft !== null && (
        <div>
          <p className="qitem__label">{editing ? "Your reply" : "Drafted reply"}</p>
          {editing ? (
            <textarea aria-label="Your reply" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
          ) : (
            <p className="qitem__draft">{item.draft}</p>
          )}
          <p className="muted small" style={{ marginBlockStart: 6 }}>
            {consequence(action)}
            {!boot.whatsapp.connected && " WhatsApp is simulated here, so it won't reach a real person."}
          </p>
        </div>
      )}

      {item.kind === "batch" && item.batch && (
        <div>
          <p className="qitem__label">
            {item.batch.count} {item.batch.count === 1 ? "message" : "messages"}, for example
          </p>
          {item.batch.preview.map((m, i) => (
            <p key={i} className="qitem__draft" style={{ marginBlockEnd: 6 }}>
              <strong>{m.name}:</strong> {m.body}
            </p>
          ))}
          <p className="muted small">{item.detail}</p>
        </div>
      )}

      {edit && (
        <div className="qitem__actions">
          {item.kind === "reply" && item.draft !== null ? (
            <>
              <Button variant="primary" icon="send" busy={approve.isPending} onClick={() => void run(() => approve.mutateAsync(editing ? text : null), "Sent")}>
                {editing ? "Send my reply" : "Approve and send"}
              </Button>
              <Button icon="edit" onClick={() => setEditing((e) => !e)} disabled={approve.isPending}>
                {editing ? "Use the draft" : "Edit before sending"}
              </Button>
              <Button variant="quiet" busy={dismiss.isPending} onClick={() => void run(() => dismiss.mutateAsync(undefined), "Dismissed. Nothing was sent.")}>
                Dismiss without sending
              </Button>
            </>
          ) : item.kind === "batch" ? (
            <>
              <Button variant="primary" icon="send" busy={approve.isPending} onClick={() => void run(() => approve.mutateAsync(null), "Sent")}>
                Send all {item.batch?.count ?? ""}
              </Button>
              <Button variant="quiet" busy={dismiss.isPending} onClick={() => void run(() => dismiss.mutateAsync(undefined), "Dismissed. Nothing was sent.")}>
                Don't send them
              </Button>
            </>
          ) : (
            <Button icon="check" busy={done.isPending} onClick={() => void run(() => done.mutateAsync(undefined), "Marked as done")}>
              Mark as done
            </Button>
          )}
          <span className="qitem__links">
            {item.conversation_id && can("messages") && <Link to={`/messages/${item.conversation_id}`}>Open the chat</Link>}
            {record && <Link to={record}>Open the record</Link>}
          </span>
        </div>
      )}
    </article>
  );
}

function Done({ item }: { item: Item }) {
  const record = linkTo(item.entity, item.entity_id);
  return (
    <article className="qitem qitem--done">
      <div className="qitem__head">
        <div>
          <p className="qitem__title">{item.title}</p>
          <p className="muted small">
            {item.outcome ?? item.status} · {item.resolved_at ? ago(item.resolved_at) : ""}
          </p>
        </div>
        <Badge tone={item.status === "dismissed" ? "neutral" : "good"}>{item.status === "dismissed" ? "Dismissed" : "Done"}</Badge>
      </div>
      {(item.conversation_id || record) && (
        <span className="qitem__links">
          {item.conversation_id && <Link to={`/messages/${item.conversation_id}`}>Open the chat</Link>}
          {record && <Link to={record}>Open the record</Link>}
        </span>
      )}
    </article>
  );
}
