// A CA firm's client sends their documents here: photos of bills straight
// from the phone's camera, PDFs or Excel registers. No password: the link
// is theirs alone, and the firm can replace it at any time.

import { useRef, useState } from "react";
import { useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { formatMonth } from "../../../shared/dates.ts";
import { upload } from "../../lib/api.ts";
import { Button, Note } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { PublicShell, PublicState, usePublic, type Face } from "./Shell.tsx";

interface PortalData extends Face {
  client: { name: string; contact: string; gst: boolean };
  period: string;
  months: { period: string; count: number; missing: string[] }[];
  recent: { filename: string; period: string; at: string; status: string }[];
}

export function PortalView() {
  const { token = "" } = useParams();
  const q = usePublic<PortalData>(`/portal/${token}`);
  const qc = useQueryClient();
  const [period, setPeriod] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  if (!q.data) return <PublicState error={q.error} loading={q.isLoading} />;
  const d = q.data;
  const month = period ?? d.period;
  const add = (list: FileList | null) => setFiles((f) => [...f, ...Array.from(list ?? [])].slice(0, 40));
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      for (const f of files) form.append("files", f);
      form.append("period", month);
      const r = await upload<{ added: number }>(`/public/portal/${token}/upload`, form);
      setDone(`Thank you. ${r.added} ${r.added === 1 ? "file has" : "files have"} reached ${d.brand.name} for ${formatMonth(month)}.`);
      setFiles([]);
      await qc.invalidateQueries({ queryKey: ["public"] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send them. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <PublicShell face={d} title="Send your documents">
      <section className="card" data-pad>
        <h1 tabIndex={-1}>Hello {d.client.contact}</h1>
        <p className="muted">Send {d.client.name}'s bills and statements to {d.brand.name} here. Photos are fine, as long as the whole bill can be read.</p>
        <div className="field" style={{ marginBlockStart: 14 }}>
          <label htmlFor="month" className="field__label">
            These are for
          </label>
          <select id="month" value={month} onChange={(e) => setPeriod(e.target.value)}>
            {d.months.map((m) => (
              <option key={m.period} value={m.period}>
                {formatMonth(m.period)}
              </option>
            ))}
          </select>
        </div>
        <div className="portal__pick">
          <Button variant="primary" icon="camera" onClick={() => camera.current?.click()}>
            Take a photo
          </Button>
          <Button icon="upload" onClick={() => picker.current?.click()}>
            Choose files
          </Button>
          <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => add(e.target.files)} />
          <input ref={picker} type="file" multiple accept="image/*,application/pdf,.xlsx,.csv,text/plain" className="sr-only" onChange={(e) => add(e.target.files)} />
        </div>
        {files.length > 0 && (
          <>
            <ul className="portal__files">
              {files.map((f, i) => (
                <li key={i}>
                  <Icon name={f.type.startsWith("image/") ? "camera" : "file"} />
                  <span>{f.name}</span>
                  <button type="button" className="icon-btn" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                    <Icon name="close" />
                  </button>
                </li>
              ))}
            </ul>
            <Button variant="primary" icon="send" busy={busy} onClick={() => void send()}>
              Send {files.length} {files.length === 1 ? "file" : "files"} to {d.brand.short || d.brand.name}
            </Button>
          </>
        )}
        {done && (
          <Note tone="good" icon="check">
            {done}
          </Note>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </section>
      {d.client.gst && (
        <section className="card" data-pad>
          <h2 className="card__title">Still needed</h2>
          <ul className="list">
            {d.months.map((m) => (
              <li key={m.period}>
                <span className="list__main">
                  <span className="list__title">{formatMonth(m.period)}</span>
                  <span className="list__sub">{m.missing.length ? m.missing.join(", ") : "Nothing missing that we know of. Thank you."}</span>
                </span>
                <span className="list__end muted small">{m.count} received</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {d.recent.length > 0 && (
        <section className="card" data-pad>
          <h2 className="card__title">What you've sent</h2>
          <ul className="list">
            {d.recent.map((r, i) => (
              <li key={i}>
                <span className="list__main">
                  <span className="list__title">{r.filename}</span>
                  <span className="list__sub">
                    {formatMonth(r.period)} · sent {new Date(r.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                  </span>
                </span>
                <span className="list__end small">{r.status}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PublicShell>
  );
}
