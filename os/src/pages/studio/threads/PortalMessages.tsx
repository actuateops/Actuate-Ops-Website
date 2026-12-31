// The portal's Messages (/p/studio/messages): the client's topics with an
// unread dot, one topic's conversation with a reply box and files, and
// "Start a new topic". Phone first. Opening a topic marks it read (not in
// a preview, where nothing can be sent).
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { api } from "../../../lib/api.ts";
import { EmptyState } from "../ui/index.ts";
import { PORTAL_API, portalPost, usePortal, usePortalData } from "../portal/api.ts";
import { PageHead, PageState } from "../portal/parts.tsx";
import { Composer, FilePicker, seenText, sizeText, when } from "./Composer.tsx";
import "./threads.css";
interface Topic {
  id: string;
  subject: string;
  project_name: string | null;
  status: string;
  status_label: string;
  last_at: string;
  last_text: string;
  unread: boolean;
}
interface PFile {
  id: string;
  name: string;
  type: string;
  size: number;
}
interface Conversation {
  thread: Topic;
  posts: { id: string; body: string; at: string; from: "client" | "team"; name: string; mine: boolean; files: PFile[] }[];
  seen_by: { name: string; at: string }[];
  reply_time: string | null;
}
interface TopicList {
  threads: Topic[];
  reply_time: string | null;
  projects: { id: string; name: string }[];
}
const send = (path: string, form: FormData, preview: string | null) => api<{ thread?: { id: string } }>(`${PORTAL_API}${path}`, { method: "POST", body: form, headers: preview ? { "x-studio-preview": preview } : {} });
const PREVIEW_NOTE = "This is a preview of the portal, so nothing can be sent from here.";
function Explainer({ reply }: { reply: string | null }) {
  const { me } = usePortal();
  return (
    <>
      Write to our team here. Every message stays in one place, and only the people at {me.client.name} we&apos;ve invited can see it.
      {reply ? ` ${reply.replace(/\.?$/, ".")}` : ""}
    </>
  );
}
export function PortalMessages() {
  const { base, me } = usePortal();
  const q = usePortalData<TopicList>("/threads");
  if (!q.data) return <PageState error={q.error} label="Loading your messages" />;
  const { threads, reply_time } = q.data;
  const unread = threads.filter((t) => t.unread).length;
  return (
    <div className="pt-page pm">
      <PageHead title="Messages" sub={<Explainer reply={reply_time} />}>
        {null}
      </PageHead>
      <div className="pm-actions">
        <Link className="btn" data-variant="primary" to={`${base}/messages/new`}>
          <Icon name="plus" />
          <span className="btn__label">Start a new topic</span>
        </Link>
        <span className="pm-actions__why">One topic for each thing, like &quot;Menu photos&quot;, keeps answers easy to find.</span>
      </div>
      <section className="pt-section" aria-labelledby="pm-topics">
        <div className="pt-section__head">
          <h2 id="pm-topics">Your topics</h2>
          {unread > 0 && <span className="pt-count">{unread} unread</span>}
        </div>
        {threads.length ? (
          <ul className="pm-topics">
            {threads.map((t) => (
              <li key={t.id}>
                <Link to={`${base}/messages/${t.id}`} className="pm-topic" data-unread={t.unread || undefined}>
                  <span className="pm-topic__dot" aria-hidden="true" />
                  <span className="pm-topic__main">
                    <span className="pm-topic__subject">
                      {t.unread && <span className="pt-sr">Unread: </span>}
                      {t.subject}
                    </span>
                    <span className="pm-topic__last">{t.last_text || "No messages yet"}</span>
                    <span className="pm-topic__meta">
                      {when(t.last_at)}
                      {t.project_name ? ` · ${t.project_name}` : ""}
                      {t.status === "closed" ? " · Closed" : ""}
                    </span>
                  </span>
                  <Icon name="chat" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon="chat"
            title="No messages yet"
            action={
              <Link className="btn" data-variant="primary" to={`${base}/messages/new`}>
                <span className="btn__label">Start a new topic</span>
              </Link>
            }
          >
            Ask us anything about your work with {me.agency.name}, or send us files. We&apos;ll answer here.
          </EmptyState>
        )}
      </section>
    </div>
  );
}
function Files({ files }: { files: PFile[] }) {
  const { preview } = usePortal();
  if (!files.length) return null;
  return (
    <ul className="msg-attached" aria-label="Attached files">
      {files.map((f) => (
        <li key={f.id}>
          <a href={`/api${PORTAL_API}/files/${f.id}${preview ? `?preview=${encodeURIComponent(preview)}` : ""}`} target="_blank" rel="noopener noreferrer">
            <Icon name="file" />
            <span>{f.name}</span>
            <span className="msg-attached__size">{sizeText(f.size)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
export function PortalConversation() {
  const { id = "" } = useParams();
  const { base, preview, me } = usePortal();
  const qc = useQueryClient();
  const q = usePortalData<Conversation>(`/threads/${id}`);
  const unread = q.data?.thread.unread;
  useEffect(() => {
    if (!unread || preview) return;
    void portalPost(`/threads/${id}/read`, {}).then(() => qc.invalidateQueries({ queryKey: ["portal"] }), () => undefined);
  }, [id, unread, preview, qc]);
  if (!q.data) return <PageState error={q.error} label="Loading the conversation" />;
  const { thread, posts, seen_by, reply_time } = q.data;
  const closed = thread.status === "closed";
  return (
    <div className="pt-page pm">
      <PageHead title={thread.subject} sub={`${thread.project_name ? `About ${thread.project_name}. ` : ""}${closed ? "This topic is closed." : "Reply below; our team sees it straight away."}${reply_time ? ` ${reply_time.replace(/\.?$/, ".")}` : ""}`}>
        <Link className="pm-back" to={`${base}/messages`}>
          <Icon name="chat" /> All messages
        </Link>
      </PageHead>
      <ol className="msg-posts" aria-label="Messages in this topic">
        {posts.map((p) => (
          <li key={p.id} className="msg-post" data-side={p.mine ? "mine" : p.from}>
            <div className="msg-post__head">
              <strong>{p.mine ? "You" : p.from === "team" ? `${p.name}, ${me.agency.name}` : p.name}</strong>
              <time dateTime={p.at}>{when(p.at)}</time>
            </div>
            {p.body && <p className="msg-post__body">{p.body}</p>}
            <Files files={p.files} />
          </li>
        ))}
      </ol>
      {seen_by.length > 0 && <p className="msg-seen">{seenText(seen_by)}</p>}
      <section className="pt-section" aria-label="Reply">
        <Composer
          label="Your reply"
          placeholder="Write your reply"
          sendLabel="Send reply"
          blocked={preview ? PREVIEW_NOTE : closed ? <ClosedNote base={base} /> : undefined}
          hint="Press Send reply, or Ctrl and Enter. Everyone at your company who uses the portal can read this topic."
          onSend={async (form) => {
            await send(`/threads/${id}/posts`, form, preview);
            await qc.invalidateQueries({ queryKey: ["portal"] });
          }}
        />
      </section>
    </div>
  );
}
function ClosedNote({ base }: { base: string }) {
  return (
    <>
      <p>We closed this topic. If there&apos;s more to say, start a new one and we&apos;ll pick it up from there.</p>
      <Link className="btn" data-variant="secondary" to={`${base}/messages/new`}>
        <span className="btn__label">Start a new topic</span>
      </Link>
    </>
  );
}
export function PortalNewTopic() {
  const { base, preview } = usePortal();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = usePortalData<TopicList>("/threads");
  const [subject, setSubject] = useState("");
  const [project, setProject] = useState("");
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    if (subject.trim().length < 2) return setError("Give the topic a short subject first.");
    if (!body.trim() && !files.length) return setError("Write your message, or attach a file.");
    const form = new FormData();
    form.append("subject", subject.trim());
    form.append("body", body.trim());
    if (project) form.append("project_id", project);
    for (const f of files) form.append("files", f);
    setBusy(true);
    setError("");
    try {
      const r = await send("/threads", form, preview);
      await qc.invalidateQueries({ queryKey: ["portal"] });
      navigate(`${base}/messages/${r.thread!.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't send. Try again.");
      setBusy(false);
    }
  };
  return (
    <div className="pt-page pm">
      <PageHead title="Start a new topic" sub={<>Tell us in a few words what it&apos;s about, then write your message. You can attach up to 20 files.{q.data?.reply_time ? ` ${q.data.reply_time.replace(/\.?$/, ".")}` : ""}</>}>
        <Link className="pm-back" to={`${base}/messages`}>
          <Icon name="chat" /> All messages
        </Link>
      </PageHead>
      {preview ? (
        <div className="msg-blocked">{PREVIEW_NOTE}</div>
      ) : (
        <form
          className="pm-new"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label className="pm-field">
            <span>Subject</span>
            <input className="input" value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} placeholder="For example: Photos for the menu page" required />
          </label>
          {(q.data?.projects.length ?? 0) > 0 && (
            <label className="pm-field">
              <span>About a project (optional)</span>
              <select className="input" value={project} onChange={(e) => setProject(e.target.value)}>
                <option value="">Nothing in particular</option>
                {q.data!.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="pm-field">
            <span>Your message</span>
            <textarea className="input" rows={5} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write your message" />
          </label>
          <FilePicker files={files} onChange={setFiles} disabled={busy} />
          {error && (
            <p className="msg-composer__error" role="alert">
              {error}
            </p>
          )}
          <div className="msg-composer__send">
            <Button type="submit" variant="primary" icon="send" busy={busy}>
              Send to our team
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
