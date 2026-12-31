// The message box both sides use: a message, files to attach (up to 20,
// 15 MB each) and the send button, which keeps its size while sending.
// The team's box can also switch to a team-only note.
import { useId, useRef, useState, type ReactNode } from "react";
import { Button } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
export const MAX_FILES = 20;
const MAX_BYTES = 15 * 1024 * 1024;
export const sizeText = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
/** Files chosen for a message, with a way to take one off again. */
export function FilePicker({ files, onChange, disabled }: { files: File[]; onChange: (f: File[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [error, setError] = useState("");
  const add = (list: FileList | null) => {
    const picked = [...(list ?? [])];
    const big = picked.find((f) => f.size > MAX_BYTES);
    const next = [...files, ...picked.filter((f) => f.size <= MAX_BYTES)].slice(0, MAX_FILES);
    setError(big ? `${big.name} is larger than 15 MB, so it wasn't added.` : files.length + picked.length > MAX_FILES ? `You can attach up to ${MAX_FILES} files to one message.` : "");
    onChange(next);
    if (input.current) input.current.value = "";
  };
  return (
    <div className="msg-files">
      <input ref={input} id={id} type="file" multiple className="msg-files__input" onChange={(e) => add(e.target.files)} disabled={disabled} aria-describedby={`${id}-hint`} />
      <label htmlFor={id} className="btn" data-variant="quiet" data-size="small" aria-disabled={disabled || undefined}>
        <Icon name="attach" />
        <span className="btn__label">Attach files</span>
      </label>
      <span id={`${id}-hint`} className="msg-files__hint">
        Photos, PDFs, documents and spreadsheets, up to 15 MB each.
      </span>
      {error && (
        <p className="msg-files__error" role="alert">
          {error}
        </p>
      )}
      {files.length > 0 && (
        <ul className="msg-files__list" aria-label="Files to send">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              <Icon name="file" />
              <span className="msg-files__name">{f.name}</span>
              <span className="msg-files__size">{sizeText(f.size)}</span>
              <button type="button" className="msg-files__remove" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`}>
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
export interface ComposerProps {
  /** The box's label, said to screen readers and shown above it. */
  label: string;
  placeholder: string;
  sendLabel: string;
  /** Sends the message (body, files, and `internal` for a team note). Throws to keep what was typed. */
  onSend: (form: FormData) => Promise<void>;
  /** Why nothing can be sent here (a preview, a closed topic), instead of the box. */
  blocked?: ReactNode;
  /** The team's box: a switch between a reply and a team-only note. */
  teamNote?: { clientName: string };
  hint?: ReactNode;
}
export function Composer({ label, placeholder, sendLabel, onSend, blocked, teamNote, hint }: ComposerProps) {
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useId();
  if (blocked) return <div className="msg-blocked">{blocked}</div>;
  const send = async () => {
    if (!body.trim() && !files.length) {
      setError("Write a message or attach a file first.");
      return;
    }
    const form = new FormData();
    form.append("body", body.trim());
    if (note) form.append("internal", "true");
    for (const f of files) form.append("files", f);
    setBusy(true);
    setError("");
    try {
      await onSend(form);
      setBody("");
      setFiles([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't send. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="msg-composer"
      data-note={note || undefined}
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      {teamNote && (
        <div className="msg-mode" role="radiogroup" aria-label="What you're writing" aria-describedby={`${id}-mode`}>
          <button type="button" role="radio" aria-checked={!note} className="msg-mode__opt" onClick={() => setNote(false)}>
            <Icon name="send" /> Reply to {teamNote.clientName}
          </button>
          <button type="button" role="radio" aria-checked={note} className="msg-mode__opt" onClick={() => setNote(true)}>
            <Icon name="eye" /> Team-only note
          </button>
          <p id={`${id}-mode`} className="msg-mode__why">
            {note ? `Only your team sees a team-only note. ${teamNote.clientName} never does, and isn't told about it.` : `A reply shows in ${teamNote.clientName}'s portal, and the people in this conversation are told about it.`}
          </p>
        </div>
      )}
      <label htmlFor={`${id}-body`} className="msg-composer__label">
        {note ? "Team-only note" : label}
      </label>
      <textarea
        id={`${id}-body`}
        className="input msg-composer__text"
        rows={3}
        maxLength={5000}
        value={body}
        placeholder={note ? "Only your team will see this." : placeholder}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
        }}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      {hint && (
        <p id={`${id}-hint`} className="msg-composer__hint">
          {hint}
        </p>
      )}
      <FilePicker files={files} onChange={setFiles} disabled={busy} />
      {error && (
        <p className="msg-composer__error" role="alert">
          {error}
        </p>
      )}
      <div className="msg-composer__send">
        <Button type="submit" variant="primary" icon={note ? "eye" : "send"} busy={busy}>
          {note ? "Add team-only note" : sendLabel}
        </Button>
      </div>
    </form>
  );
}
/** "2:15 pm" today, "Yesterday, 2:15 pm", or "31 Dec, 2:15 pm". */
export function when(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?([ap])\.?m\.?/i, " $1m").toLowerCase();
  const day = (x: Date) => x.toDateString();
  if (day(d) === day(now)) return time;
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (day(d) === day(y)) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) })}, ${time}`;
}
/** "Seen by Aditi, 2:15 pm" (and the others who've seen it). */
export function seenText(seen: { name: string; at: string }[]): string {
  if (!seen.length) return "";
  const last = seen[seen.length - 1]!;
  const names = seen.map((s) => s.name);
  const who = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `Seen by ${who}, ${when(last.at)}`;
}
