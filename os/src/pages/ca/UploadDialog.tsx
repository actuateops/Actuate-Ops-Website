// Upload documents for a client and month: bills, invoices, statements.
// Each file is saved, then read and checked in the background, so the
// dialog closes as soon as the files are in.

import { useEffect, useId, useRef, useState } from "react";
import { upload } from "../../lib/api.ts";
import { useRefresh } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, RefPicker } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button } from "../../components/ui.tsx";
import { MonthSelect, errorText, periodFor } from "./common.tsx";

const ACCEPT = "image/*,application/pdf,.pdf,.heic,.csv,.txt,.xls,.xlsx,text/csv,text/plain,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const MAX_FILES = 40;
const MAX_SIZE = 15 * 1024 * 1024;

const sizeText = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export function UploadDialog({ open, onClose, clientId = "", period }: { open: boolean; onClose: () => void; clientId?: string; period?: string }) {
  const boot = useBoot();
  const toast = useToast();
  const refresh = useRefresh();
  const [client, setClient] = useState(clientId);
  const [month, setMonth] = useState(period || periodFor(boot.today));
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const clientField = useId();
  const monthField = useId();
  const filesLabel = useId();
  const filesHint = useId();

  useEffect(() => {
    if (!open) return;
    setClient(clientId);
    setMonth(period || periodFor(boot.today));
    setFiles([]);
    setError(null);
  }, [open]); // eslint-disable-line

  const add = (list: FileList | null) => {
    if (!list?.length) return;
    setError(null);
    setFiles((f) => {
      const seen = new Set(f.map((x) => `${x.name}|${x.size}`));
      return [...f, ...[...list].filter((x) => !seen.has(`${x.name}|${x.size}`))];
    });
  };

  const submit = async () => {
    setError(null);
    if (!client) return setError("Choose the client these documents are for.");
    if (!files.length) return setError("Choose at least one file.");
    if (files.length > MAX_FILES) return setError(`Send ${MAX_FILES} files or fewer at a time.`);
    const big = files.find((f) => f.size > MAX_SIZE);
    if (big) return setError(`${big.name} is larger than 15 MB.`);
    const form = new FormData();
    form.append("client_id", client);
    form.append("period", month);
    for (const f of files) form.append("files", f);
    setBusy(true);
    try {
      const r = await upload<{ added: number; ids: string[] }>("/ca/docs", form);
      toast(r.added === 1 ? "1 document uploaded. It's being read now." : `${r.added} documents uploaded. They're being read now.`);
      onClose();
      void refresh();
      // Reading happens after the upload; fetch again as results come in.
      setTimeout(() => void refresh(), 2500);
      setTimeout(() => void refresh(), 7000);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Upload documents" description="Bills, invoices and statements for one client and month. Each file is read and checked as soon as it's in." size="medium">
      <form
        className="dialog__body"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="form-grid">
          <Field label="Client" id={clientField} required>
            <RefPicker id={clientField} entity="client" value={client} onChange={(v) => setClient(v)} />
          </Field>
          <Field label="Month" id={monthField} required hint="The month whose returns these belong to.">
            <MonthSelect id={monthField} value={month} onChange={setMonth} today={boot.today} describedBy={`${monthField}-hint`} />
          </Field>
          <div className="field" data-wide>
            <span className="field__label" id={filesLabel}>
              Files
            </span>
            <div
              className="ca-drop"
              data-over={over || undefined}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                add(e.dataTransfer.files);
              }}
            >
              <Icon name="upload" />
              <p>Drop files here, or</p>
              <Button icon="attach" onClick={() => input.current?.click()} aria-describedby={`${filesLabel} ${filesHint}`}>
                Choose files
              </Button>
              <p className="ca-drop__hint" id={filesHint}>
                Photos, PDFs, Excel or CSV files. Up to {MAX_FILES} at a time, 15 MB each.
              </p>
              <input
                ref={input}
                type="file"
                multiple
                hidden
                accept={ACCEPT}
                onChange={(e) => {
                  add(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
            {files.length > 0 && (
              <ul className="ca-files" aria-label="Chosen files">
                {files.map((f, i) => (
                  <li key={`${f.name}|${f.size}`}>
                    <span title={f.name}>{f.name}</span>
                    <span className="muted">{sizeText(f.size)}</span>
                    <button type="button" className="items__remove" aria-label={`Remove ${f.name}`} onClick={() => setFiles((all) => all.filter((_, j) => j !== i))}>
                      <Icon name="close" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" icon="upload" busy={busy}>
            Upload documents
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
