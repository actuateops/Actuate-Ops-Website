// The WhatsApp inbox: every chat, drafts to approve inline, replies by
// hand, and the record each chat belongs to. Until the business's number is
// connected, a simulator plays the other side so the team (and prospects)
// can see exactly what the assistant would do.

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { Conversation, Message } from "../../../shared/api.ts";
import { addDays, dayName, formatDate, formatTime, weekdayOf } from "../../../shared/dates.ts";
import { phone as fmtPhone } from "../../../shared/format.ts";
import { fileToBase64, post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { linkTo } from "../../app/links.ts";
import { useBoot, useCan, useProduct, useUi } from "../../app/boot.tsx";
import { Avatar, Badge, Button, Card, Empty, Explained, Loading, Note, PageHead, SearchBox } from "../../components/ui.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";

interface Thread {
  conversation: Conversation & { offer: unknown };
  messages: Message[];
  about: { entity: string; id: string; title: string; status: string | null; data: Record<string, unknown>; next?: { data: { start: string; treatment_name: string } } | null; event?: { id: string; title: string } | null } | null;
  connected: boolean;
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const when = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString() ? clock(iso) : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

export function Inbox() {
  const { id } = useParams();
  const [q, setQ] = useState("");
  const [starting, setStarting] = useState(false);
  const list = useApi<{ items: Conversation[]; connected: boolean }>(`/conversations${q ? `?q=${encodeURIComponent(q)}` : ""}`, { refetchInterval: 8_000 });
  const can = useCan();
  const boot = useBoot();
  return (
    <>
      <PageHead
        title="WhatsApp"
        sub={boot.whatsapp.connected ? "Every chat with your customers in one place. Drafted replies wait here and in Needs a person until someone approves them." : "Every chat in one place. WhatsApp isn't connected yet, so the simulator plays the other side and nothing reaches a real person."}
        actions={
          can("messages", "edit") && (
            <Button icon="plus" onClick={() => setStarting(true)}>
              Start a chat
            </Button>
          )
        }
      />
      <Card pad={false}>
        <div className="inbox" data-open={id ? true : undefined}>
          <div className="inbox__list">
            <div className="inbox__search">
              <SearchBox value={q} onChange={setQ} placeholder="Search by name or number" />
            </div>
            {list.isLoading ? (
              <Loading />
            ) : !list.data?.items.length ? (
              <Empty icon="chat" title={q ? "No chats match" : "No chats yet"}>
                {!q && <p>{boot.whatsapp.connected ? "Chats appear here when someone messages your business number." : "Use the simulator to send a message as a customer would."}</p>}
              </Empty>
            ) : (
              <ul className="convs">
                {list.data.items.map((c) => (
                  <li key={c.id}>
                    <Link to={`/messages/${c.id}`} className="conv" aria-current={c.id === id ? "page" : undefined}>
                      <Avatar name={c.name || "?"} size={36} colour={c.unread ? "var(--brand)" : "#94a3b8"} />
                      <span className="conv__name">{c.name || fmtPhone(c.phone)}</span>
                      <span className="conv__time">{when(c.last_at)}</span>
                      <span className="conv__last">
                        {c.drafts > 0 && (
                          <Badge tone="brand">
                            {c.drafts} {c.drafts === 1 ? "draft" : "drafts"}
                          </Badge>
                        )}{" "}
                        {c.last_text}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {id ? <ThreadView id={id} key={id} /> : <NoThread />}
        </div>
      </Card>
      {!boot.whatsapp.connected && can("messages") && <Simulator conversationId={id ?? null} />}
      {starting && <StartChat onClose={() => setStarting(false)} />}
    </>
  );
}

function NoThread() {
  return (
    <div className="thread thread--empty">
      <Empty icon="chat" title="Choose a chat">
        <p>Pick a chat on the left to read it and reply.</p>
      </Empty>
    </div>
  );
}

function ThreadView({ id }: { id: string }) {
  const t = useApi<Thread>(`/conversations/${id}`, { refetchInterval: 5_000 });
  const can = useCan();
  const toast = useToast();
  const nav = useNavigate();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const send = useAction((body: string) => post(`/conversations/${id}/send`, { text: body }));
  const count = t.data?.messages.length ?? 0;
  useEffect(() => {
    void post(`/conversations/${id}/read`).catch(() => null);
  }, [id, count]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [count]);
  if (t.isLoading) return <Loading />;
  if (!t.data) return <NoThread />;
  const { conversation: c, messages, about } = t.data;
  const record = about ? linkTo(about.entity, about.id, { parent_id: about.event?.id ?? null }) : null;
  const alert = about?.entity === "patient" && typeof about.data.alert === "string" && about.data.alert ? about.data.alert : null;
  return (
    <div className="thread">
      <header className="thread__head">
        <button type="button" className="icon-btn thread__back" aria-label="Back to all chats" onClick={() => nav("/messages")}>
          <Icon name="chevronLeft" />
        </button>
        <Avatar name={c.name || "?"} size={36} />
        <div className="thread__who">
          <p className="list__title">{c.name || fmtPhone(c.phone)}</p>
          <p className="muted small">
            {fmtPhone(c.phone)}
            {about && (
              <>
                {" · "}
                {record ? <Link to={record}>{about.title || "Open the record"}</Link> : about.title}
              </>
            )}
          </p>
        </div>
        {about?.next && <Badge tone="info">Next visit {formatDate(about.next.data.start.slice(0, 10), { weekday: true, noYear: true })}, {formatTime(about.next.data.start)}</Badge>}
        {about?.event && <Badge tone="brand">{about.event.title}</Badge>}
      </header>
      {alert && (
        <div className="thread__alert">
          <Note tone="bad" icon="alert">
            <strong>Medical alert:</strong> {alert}
          </Note>
        </div>
      )}
      <div className="thread__msgs" aria-live="polite">
        {messages.map((m) => (
          <Bubble key={m.id} m={m} canEdit={can("messages", "edit")} onUse={(body) => setText(body)} />
        ))}
        <div ref={end} />
      </div>
      {can("messages", "edit") && (
        <form
          className="composer"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!text.trim()) return;
            try {
              await send.mutateAsync(text);
              setText("");
            } catch (err) {
              toast(err instanceof Error ? err.message : "Couldn't send it.", "error");
            }
          }}
        >
          <label htmlFor="reply" className="sr-only">
            Your reply
          </label>
          <textarea
            id="reply"
            rows={1}
            value={text}
            placeholder="Write a reply"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <Button type="submit" variant="primary" icon="send" busy={send.isPending}>
            Send
          </Button>
        </form>
      )}
    </div>
  );
}

function Bubble({ m, canEdit, onUse }: { m: Message; canEdit: boolean; onUse: (body: string) => void }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(m.body);
  const approve = useAction((t: string | null) => post(`/messages/${m.id}/approve`, t === null ? {} : { text: t }));
  const discard = useAction(() => post(`/messages/${m.id}/discard`));
  const meta = m.meta ?? {};
  const file = m.file_id ? (
    <a className="bubble__file" href={`/api/files/${m.file_id}`} target="_blank" rel="noopener">
      <Icon name={m.kind === "image" ? "camera" : m.kind === "audio" ? "mic" : "file"} />
      {m.kind === "image" ? "Photo" : m.kind === "audio" ? "Voice note" : "Document"}
    </a>
  ) : null;
  if (m.status === "draft") {
    const shadow = meta.shadow === true;
    return (
      <div className="bubble" data-dir="out" data-status="draft">
        <div className="bubble__draft">
          <span className="bubble__draft-label">{shadow ? "Suggested reply (shadow mode: not sent)" : meta.scheduled ? "Scheduled message, waiting for approval" : "Drafted reply, waiting for approval"}</span>
          {editing ? <textarea aria-label="Edit the reply" rows={4} value={text} onChange={(e) => setText(e.target.value)} /> : <span>{m.body}</span>}
          {canEdit && (
            <div className="bubble__actions">
              {shadow ? (
                <Button size="small" onClick={() => onUse(m.body)}>
                  Use as my reply
                </Button>
              ) : (
                <>
                  <Button size="small" variant="quiet" busy={discard.isPending} onClick={() => void discard.mutateAsync(undefined).then(() => toast("Discarded"))}>
                    Discard
                  </Button>
                  <Button size="small" onClick={() => setEditing((e) => !e)}>
                    {editing ? "Use the draft" : "Edit"}
                  </Button>
                  <Button
                    size="small"
                    variant="primary"
                    busy={approve.isPending}
                    onClick={() =>
                      void approve
                        .mutateAsync(editing ? text : null)
                        .then(() => toast("Sent"))
                        .catch((err: unknown) => toast(err instanceof Error ? err.message : "Couldn't send it.", "error"))
                    }
                  >
                    {editing ? "Send my version" : "Approve and send"}
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="bubble" data-dir={m.direction} data-status={m.status}>
      {file}
      {m.body && <span>{m.body}</span>}
      <span className="bubble__meta">
        {meta.ai === true && m.direction === "out" && <span title="Drafted by the assistant">Assistant</span>}
        {meta.simulated === true && <span>Simulated</span>}
        {m.status === "failed" && (
          <span className="bubble__failed">
            <Icon name="alert" />
            Not sent{typeof meta.error === "string" ? `: ${meta.error}` : ""}
          </span>
        )}
        <span>{clock(m.created_at)}</span>
        {m.direction === "out" && m.status !== "failed" && <span aria-label={m.status}>{m.status === "read" ? "✓✓ read" : m.status === "delivered" ? "✓✓" : "✓"}</span>}
      </span>
    </div>
  );
}

function StartChat({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const start = useAction(() => post<{ id: string }>("/conversations", { phone, name, text }));
  return (
    <Dialog open onClose={onClose} title="Start a chat" size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const r = await start.mutateAsync(undefined);
            onClose();
            nav(`/messages/${r.id}`);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't start it.");
          }
        }}
      >
        <div className="field">
          <label htmlFor="sc-phone" className="field__label">
            Mobile number
          </label>
          <input id="sc-phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98450 12345" />
        </div>
        <div className="field">
          <label htmlFor="sc-name" className="field__label">
            Name
          </label>
          <input id="sc-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="sc-text" className="field__label">
            First message (optional)
          </label>
          <textarea id="sc-text" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          <p className="field__hint">On WhatsApp, the first message to someone who hasn't written in the last day needs an approved template.</p>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={start.isPending}>
            Open the chat
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ---------- The simulator ----------

/** What the simulator says after outcomes every product's pipeline can give. Each product adds its own (its entry's outcomes). */
const OUTCOMES: Record<string, string> = {
  handover: "It's not something the assistant answers, so it went to a person.",
  noted: "Noted. No reply was needed.",
};

function Simulator({ conversationId }: { conversationId: string | null }) {
  const boot = useBoot();
  const p = useProduct();
  const ui = useUi();
  const nav = useNavigate();
  const toast = useToast();
  const thread = useApi<Thread>(conversationId ? `/conversations/${conversationId}` : null);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const c = thread.data?.conversation;
  useEffect(() => {
    if (c) {
      setPhone(c.phone);
      setName(c.name);
    }
    // Only when a different chat is opened, so typing isn't overwritten.
  }, [c?.id]);
  const day = useMemo(() => {
    const next = weekdayOf(addDays(boot.today, 1)) === 0 ? addDays(boot.today, 2) : addDays(boot.today, 1);
    return dayName(next);
  }, [boot.today]);
  const about = thread.data?.about ?? null;
  const presets = ui.presets?.({ today: boot.today, nextDay: day, about }) ?? [];
  const sim = useAction(async () => {
    const f = file ? { name: file.name, type: file.type || "application/octet-stream", base64: await fileToBase64(file) } : undefined;
    return post<{ conversation_id: string; outcome: string }>("/simulate", { phone, name, text, file: f });
  });
  const outcome: Record<string, string> = { ...OUTCOMES, ...ui.outcomes };
  return (
    <Card title="Try it as a customer" sub={`Write a message as one of your ${p.customer.many} would. It goes through exactly what a real WhatsApp message would.`} className="no-print">
      <Explained why={`WhatsApp isn't connected yet, so this plays the ${p.customer.one}'s side. ${boot.demo ? "This is a demo: nothing here reaches a real person." : "Once the business number is connected, this switches off."} What the assistant drafts lands in the chat above and in Needs a person.`}>
        {(db) => (
          <form
            className="sim"
            aria-describedby={db}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const r = await sim.mutateAsync(undefined);
                toast(outcome[r.outcome] ?? "Sent.");
                setText("");
                setFile(null);
                if (fileInput.current) fileInput.current.value = "";
                nav(`/messages/${r.conversation_id}`);
              } catch (err) {
                toast(err instanceof Error ? err.message : "That didn't work.", "error");
              }
            }}
          >
            <div className="form-grid">
              <div className="field">
                <label htmlFor="sim-phone" className="field__label">
                  From (mobile number)
                </label>
                <input id="sim-phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Any number, e.g. 98765 43210" />
              </div>
              <div className="field">
                <label htmlFor="sim-name" className="field__label">
                  Their WhatsApp name
                </label>
                <input id="sim-name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="field" data-wide>
                <label htmlFor="sim-text" className="field__label">
                  Message
                </label>
                <textarea id="sim-text" rows={2} value={text} onChange={(e) => setText(e.target.value)} />
                <div className="chips" aria-label="Examples">
                  {presets.map((t) => (
                    <button
                      key={t.text}
                      type="button"
                      className="chip"
                      onClick={() => {
                        if (t.file) setFile(t.file());
                        setText(t.text);
                      }}
                    >
                      {t.text}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field" data-wide>
                <label htmlFor="sim-file" className="field__label">
                  Attach a file (optional)
                </label>
                <input id="sim-file" ref={fileInput} type="file" accept="image/*,application/pdf,text/plain,.csv,.xlsx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                {file && <p className="field__hint">Attached: {file.name}</p>}
              </div>
            </div>
            <div className="dialog__actions" style={{ borderBlockStart: 0, paddingBlockStart: 0 }}>
              <Button type="submit" variant="primary" icon="send" busy={sim.isPending}>
                Send as the {p.customer.one}
              </Button>
            </div>
          </form>
        )}
      </Explained>
    </Card>
  );
}
