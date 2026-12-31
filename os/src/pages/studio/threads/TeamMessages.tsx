// The team's Client messages: an inbox of topics across clients (unread
// first) with the conversation beside it on desktop, or on its own page on
// phones. The same inbox, for one client, is the client page's Messages
// tab. Opening a topic marks it read for the team. Team-only notes are
// marked "Team only", and "Seen by" sits under the last post the client
// can see.
import { useEffect, useId, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useCan } from "../../../app/boot.tsx";
import { Button } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { useToast } from "../../../components/Toast.tsx";
import { api, post } from "../../../lib/api.ts";
import { useApi, useList } from "../../../lib/data.ts";
import { Avatar, Breadcrumbs, EmptyState, Skeleton, useMedia } from "../ui/index.ts";
import { Composer, FilePicker, seenText, sizeText, when } from "./Composer.tsx";
import "../projects/projects.css";
import "./threads.css";
export interface Row {
  id: string;
  subject: string;
  client_id: string;
  client_name: string;
  project_id: string | null;
  project_name: string | null;
  team_only: boolean;
  status: "open" | "closed";
  status_label: string;
  last_at: string;
  last_text: string;
  team_unread: number;
  unread: boolean;
}
interface Inbox {
  threads: Row[];
  unread: number;
  clients: { id: string; name: string; unread: number; threads: number }[];
}
interface TFile {
  id: string;
  name: string;
  type: string;
  size: number;
}
interface Detail {
  thread: Row;
  posts: { id: string; body: string; at: string; from: "team" | "client" | "system"; name: string; internal: boolean; mine: boolean; files: TFile[] }[];
  seen_by: { name: string; at: string; client: boolean }[];
  seen_post: string | null;
  contacts: { id: string; name: string }[];
}
const T = "/studio/threads";
const first = (name: string) => name.split(" ")[0] ?? name;
/** The inbox list, newest activity first with unread on top (the server's order). */
function TopicList({ rows, selected, hrefFor, showClient }: { rows: Row[]; selected: string | null; hrefFor: (id: string) => string; showClient: boolean }) {
  return (
    <ul className="tm-list" aria-label="Topics">
      {rows.map((r) => (
        <li key={r.id}>
          <Link to={hrefFor(r.id)} className="tm-row" aria-current={r.id === selected ? "true" : undefined} data-unread={r.team_unread > 0 || undefined}>
            <span className="tm-row__dot" aria-hidden="true" />
            <span className="tm-row__main">
              <span className="tm-row__top">
                <span className="tm-row__subject">{r.subject}</span>
                <time className="tm-row__time" dateTime={r.last_at}>
                  {when(r.last_at)}
                </time>
              </span>
              <span className="tm-row__meta">
                {showClient && <span>{r.client_name}</span>}
                {r.project_name && <span>{r.project_name}</span>}
                {r.team_only && <span className="tm-tag tm-tag--team">Team only</span>}
                {r.status === "closed" && <span className="tm-tag">Closed</span>}
              </span>
              <span className="tm-row__last">{r.last_text || "No messages yet"}</span>
            </span>
            {r.team_unread > 0 && (
              <span className="tm-row__count" aria-label={`${r.team_unread} unread from the client`}>
                {r.team_unread}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
function Files({ files }: { files: TFile[] }) {
  if (!files.length) return null;
  return (
    <ul className="msg-attached" aria-label="Attached files">
      {files.map((f) => (
        <li key={f.id}>
          <a href={`/api/files/${f.id}`} target="_blank" rel="noopener noreferrer">
            <Icon name="file" />
            <span>{f.name}</span>
            <span className="msg-attached__size">{sizeText(f.size)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
/** One topic: its posts, "Seen by", the reply box and Close or Reopen. */
function ConversationPane({ id, backTo, showClient }: { id: string; backTo: string | null; showClient: boolean }) {
  const q = useApi<Detail>(`${T}/${id}`);
  const qc = useQueryClient();
  const toast = useToast();
  const edit = useCan()("threads", "edit");
  const why = useId();
  const [busy, setBusy] = useState(false);
  const unread = q.data ? q.data.thread.unread : false;
  useEffect(() => {
    if (!unread) return;
    void post(`${T}/${id}/read`).then(() => qc.invalidateQueries({ queryKey: ["api"] }), () => undefined);
  }, [id, unread, qc]);
  if (q.error) return <div className="tm-pane"><EmptyState icon="chat" title="This conversation couldn't load">{q.error instanceof Error ? q.error.message : "Try again in a moment."}</EmptyState></div>;
  if (!q.data) return <div className="tm-pane"><Skeleton rows={5} label="Loading the conversation" /></div>;
  const { thread, posts, seen_by, seen_post } = q.data;
  const closed = thread.status === "closed";
  const toggle = async () => {
    setBusy(true);
    try {
      await post(`${T}/${id}/${closed ? "reopen" : "close"}`);
      await qc.invalidateQueries({ queryKey: ["api"] });
      toast(closed ? "Topic reopened." : "Topic closed. The client can still read it.", "info");
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work. Try again.", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="tm-pane" aria-labelledby={`${id}-title`}>
      <header className="tm-pane__head">
        {backTo && (
          <Link className="tm-back" to={backTo}>
            <Icon name="chat" /> All topics
          </Link>
        )}
        <h2 id={`${id}-title`} className="tm-pane__title">
          {thread.subject}
        </h2>
        <p className="tm-pane__sub">
          {showClient && <Link to={`/clients/${thread.client_id}`}>{thread.client_name}</Link>}
          {showClient && " · "}
          {thread.project_name ? <Link to={`/projects/${thread.project_id}`}>{thread.project_name}</Link> : "Not about one project"}
          {" · "}
          {thread.team_only ? <span className="tm-tag tm-tag--team">Team only: the client never sees this topic</span> : closed ? "Closed" : "Open"}
        </p>
        {edit && (
          <div className="tm-pane__actions">
            <Button size="small" variant="secondary" icon={closed ? "refresh" : "check"} busy={busy} onClick={() => void toggle()} aria-describedby={why}>
              {closed ? "Reopen topic" : "Close topic"}
            </Button>
            <span id={why} className="tm-why">
              {closed ? "Reopening lets the client reply in this topic again." : "Close it when it's settled: the client can still read it, and starts a new topic to write again."}
            </span>
          </div>
        )}
      </header>
      <ol className="msg-posts" aria-label="Messages">
        {posts.map((p) => (
          <li key={p.id} className="msg-post" data-side={p.internal ? "note" : p.from === "client" ? "client" : "mine"}>
            <div className="msg-post__head">
              <Avatar name={p.name || "?"} size={24} />
              <strong>{p.name}</strong>
              {p.internal && <span className="tm-tag tm-tag--team">Team only</span>}
              {p.from === "client" && <span className="tm-tag tm-tag--client">Client</span>}
              <time dateTime={p.at}>{when(p.at)}</time>
            </div>
            {p.body && <p className="msg-post__body">{p.body}</p>}
            <Files files={p.files} />
            {p.id === seen_post && seen_by.length > 0 && <p className="msg-seen">{seenText([...seen_by.filter((s) => s.client), ...seen_by.filter((s) => !s.client)].map((s) => ({ ...s, name: first(s.name) })))}</p>}
          </li>
        ))}
      </ol>
      {edit ? (
        <Composer
          label={thread.team_only ? "Note for the team" : `Reply to ${thread.client_name}`}
          placeholder={thread.team_only ? "Only your team sees this topic." : "Write your reply"}
          sendLabel={thread.team_only ? "Add note" : "Send reply"}
          teamNote={thread.team_only ? undefined : { clientName: thread.client_name }}
          hint={closed && !thread.team_only ? "This topic is closed; a reply still shows in the client's portal." : undefined}
          onSend={async (form) => {
            await api(`${T}/${id}/posts`, { method: "POST", body: form });
            await qc.invalidateQueries({ queryKey: ["api"] });
          }}
        />
      ) : (
        <p className="tm-why">Your role can read client messages but not reply.</p>
      )}
    </section>
  );
}
/** "Start a topic": with a client (or team-only), optionally about a project, with files. */
function NewTopic({ clientId, onDone }: { clientId: string | null; onDone: (id: string) => void }) {
  const clients = useList<{ name: string; status: string }>("client", { limit: 200 }, !clientId);
  const [client, setClient] = useState(clientId ?? "");
  const projects = useList<{ name: string; status: string }>("project", { parent: client, limit: 200 }, !!client);
  const [subject, setSubject] = useState("");
  const [project, setProject] = useState("");
  const [body, setBody] = useState("");
  const [teamOnly, setTeamOnly] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const qc = useQueryClient();
  const why = useId();
  const submit = async () => {
    if (!client) return setError("Pick the client this topic is with.");
    const form = new FormData();
    for (const [k, v] of [["client_id", client], ["subject", subject.trim()], ["body", body.trim()], ["project_id", project], ["team_only", teamOnly ? "true" : ""]]) if (v) form.append(k!, v!);
    for (const f of files) form.append("files", f);
    setBusy(true);
    setError("");
    try {
      const r = await api<{ thread: { id: string } }>(T, { method: "POST", body: form });
      await qc.invalidateQueries({ queryKey: ["api"] });
      onDone(r.thread.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't send. Try again.");
      setBusy(false);
    }
  };
  return (
    <form
      className="tm-new"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h2 className="tm-new__title">Start a topic</h2>
      {!clientId && (
        <label className="pm-field">
          <span>Client</span>
          <select className="input" value={client} onChange={(e) => (setClient(e.target.value), setProject(""))} required>
            <option value="">Pick a client</option>
            {(clients.data?.items ?? []).filter((c) => c.data.status !== "left").map((c) => (
              <option key={c.id} value={c.id}>
                {c.data.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="pm-field">
        <span>Subject</span>
        <input className="input" value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} placeholder="For example: Photos for the menu page" required />
      </label>
      <label className="pm-field">
        <span>About a project (optional)</span>
        <select className="input" value={project} onChange={(e) => setProject(e.target.value)} disabled={!client}>
          <option value="">Not about one project</option>
          {(projects.data?.items ?? []).filter((p) => p.data.status !== "cancelled").map((p) => (
            <option key={p.id} value={p.id}>
              {p.data.name}
            </option>
          ))}
        </select>
      </label>
      <label className="pm-field">
        <span>First message</span>
        <textarea className="input" rows={4} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <label className="tm-check">
        <input type="checkbox" checked={teamOnly} onChange={(e) => setTeamOnly(e.target.checked)} aria-describedby={why} />
        <span>Team only</span>
      </label>
      <p id={why} className="tm-why">
        {teamOnly ? "A team-only topic never shows in the client's portal, and nobody there is told about it." : "The client sees this topic in their portal, and the people who use it are told."}
      </p>
      <FilePicker files={files} onChange={setFiles} disabled={busy} />
      {error && (
        <p className="msg-composer__error" role="alert">
          {error}
        </p>
      )}
      <div className="msg-composer__send">
        <Button type="submit" variant="primary" icon="send" busy={busy}>
          {teamOnly ? "Start team-only topic" : "Start topic and notify the client"}
        </Button>
      </div>
    </form>
  );
}
/** The inbox and the open conversation; `clientId` narrows it to one client (the client page's tab). */
export function MessagesBoard({ clientId, selected, hrefFor, listHref }: { clientId: string | null; selected: string | null; hrefFor: (id: string) => string; listHref: string }) {
  const [params, setParams] = useSearchParams();
  const [client, setClient] = useState(clientId ?? "");
  const [closed, setClosed] = useState(false);
  const phone = useMedia("(max-width: 899px)");
  const edit = useCan()("threads", "edit");
  const navigate = useNavigate();
  const q = useApi<Inbox>(`${T}${clientId ? `?client=${clientId}` : ""}`);
  const starting = params.get("new") === "1";
  const setStarting = (on: boolean) => setParams(on ? { new: "1" } : {}, { replace: true });
  if (q.error) return <EmptyState icon="chat" title="Client messages couldn't load">{q.error instanceof Error ? q.error.message : "Try again in a moment."}</EmptyState>;
  if (!q.data) return <Skeleton rows={6} label="Loading client messages" />;
  const rows = q.data.threads.filter((r) => (client ? r.client_id === client : true) && (closed || r.status === "open"));
  const closedCount = q.data.threads.filter((r) => (client ? r.client_id === client : true) && r.status === "closed").length;
  const open = selected ? q.data.threads.find((r) => r.id === selected)?.id ?? selected : null;
  const list = (
    <div className="tm-inbox">
      <div className="tm-tools">
        {edit && (
          <Button variant="primary" icon="plus" onClick={() => setStarting(!starting)} aria-expanded={starting}>
            Start a topic
          </Button>
        )}
        {!clientId && (
          <label className="tm-filter">
            <span className="sr-only">Client</span>
            <select className="input" value={client} onChange={(e) => setClient(e.target.value)}>
              <option value="">All clients</option>
              {q.data.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.unread ? ` (${c.unread} unread)` : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        {closedCount > 0 && (
          <label className="tm-check">
            <input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} />
            <span>Show closed ({closedCount})</span>
          </label>
        )}
      </div>
      {starting && <NewTopic clientId={clientId} onDone={(id) => navigate(hrefFor(id))} />}
      {rows.length ? (
        <TopicList rows={rows} selected={open} hrefFor={hrefFor} showClient={!clientId} />
      ) : (
        <EmptyState icon="chat" title={q.data.threads.length ? "No open topics here" : "No client messages yet"} action={edit && !starting ? <Button variant="primary" icon="plus" onClick={() => setStarting(true)}>Start a topic</Button> : undefined}>
          When a client writes in their portal, the topic shows here with an unread count, and in Needs a person. Start one yourself to ask them something.
        </EmptyState>
      )}
    </div>
  );
  if (phone) return open ? <ConversationPane id={open} backTo={listHref} showClient={!clientId} /> : list;
  return (
    <div className="tm-split">
      {list}
      {open ? (
        <ConversationPane id={open} backTo={null} showClient={!clientId} />
      ) : (
        <div className="tm-pane tm-pane--empty">
          <EmptyState icon="chat" title="Pick a topic">
            Its messages, files and team-only notes open here. Unread topics are at the top, with a count of the client&apos;s new messages.
          </EmptyState>
        </div>
      )}
    </div>
  );
}
/** /client-messages and /client-messages/:id */
export function ClientMessagesPage() {
  const { id = null } = useParams();
  const q = useApi<Inbox>(T);
  const unread = q.data?.unread ?? 0;
  return (
    <div className="sx-page tm">
      <Breadcrumbs items={[{ label: "Client messages", to: id ? "/client-messages" : undefined }, ...(id ? [{ label: q.data?.threads.find((r) => r.id === id)?.subject ?? "Topic" }] : [])]} />
      <header className="sx-head">
        <div className="sx-head__titles">
          <h1 className="sx-title">Client messages</h1>
          <p className="sx-head__sub">Every conversation with your clients in one place, unread first{unread ? ` (${unread} unread)` : ""}. Replies show in the client&apos;s portal; team-only notes never do.</p>
        </div>
      </header>
      <MessagesBoard clientId={null} selected={id} hrefFor={(x) => `/client-messages/${x}`} listHref="/client-messages" />
    </div>
  );
}
/** The client page's Messages tab: the same inbox for one client. */
export function ClientMessagesTab({ clientId }: { clientId: string }) {
  const [params] = useSearchParams();
  const selected = params.get("topic");
  return (
    <div className="tm tm--tab">
      <p className="tm-why">This client&apos;s topics: what they see in their portal, and your team-only notes beside it. Replies notify the people in the conversation.</p>
      <MessagesBoard clientId={clientId} selected={selected} hrefFor={(x) => `/clients/${clientId}/messages?topic=${x}`} listHref={`/clients/${clientId}/messages`} />
    </div>
  );
}
