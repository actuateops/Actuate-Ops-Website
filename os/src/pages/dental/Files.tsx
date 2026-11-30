// X-rays, photos and documents for a patient, kept in the clinic's own
// storage and only shown to people who can see the patient.

import { useRef, useState } from "react";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate } from "../../../shared/dates.ts";
import { del, upload } from "../../lib/api.ts";
import { useAction, useRefresh } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { ConfirmDialog, Dialog } from "../../components/Dialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Button, Card, Empty } from "../../components/ui.tsx";
import type { FileRow, Patient } from "./kit.tsx";
import "../clinic/clinic.css";
import "./dental.css";

const SHOWABLE = /^image\/(png|jpe?g|webp|gif)$/;

const size = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function PatientFiles({ patient, files, canEdit }: { patient: Rec<Patient>; files: FileRow[]; canEdit: boolean }) {
  const boot = useBoot();
  const toast = useToast();
  const refresh = useRefresh();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [viewing, setViewing] = useState<FileRow | null>(null);
  const [removing, setRemoving] = useState<FileRow | null>(null);
  const remove = useAction((id: string) => del(`/files/${id}`));
  const images = files.filter((f) => SHOWABLE.test(f.type));
  const others = files.filter((f) => !SHOWABLE.test(f.type));
  const when = (f: FileRow) => formatDate(f.created_at.slice(0, 10), { noYear: f.created_at.slice(0, 4) === boot.today.slice(0, 4) });

  const send = async (list: FileList | null) => {
    const picked = [...(list ?? [])];
    if (!picked.length) return;
    let ok = 0;
    setProgress({ done: 0, of: picked.length });
    for (const [i, f] of picked.entries()) {
      const form = new FormData();
      form.append("file", f);
      form.append("entity", "patient");
      form.append("entity_id", patient.id);
      try {
        await upload("/files", form);
        ok++;
      } catch (err) {
        toast(`${f.name}: ${err instanceof Error ? err.message : "couldn't upload it."}`, "error");
      }
      setProgress({ done: i + 1, of: picked.length });
    }
    setProgress(null);
    if (input.current) input.current.value = "";
    if (ok) toast(ok === 1 ? "File added" : `${ok} files added`);
    void refresh();
  };

  const uploader = canEdit && (
    <div className="dn-upload">
      <input ref={input} type="file" multiple accept="image/png,image/jpeg,image/webp,image/heic,application/pdf" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void send(e.target.files)} />
      <Button variant="primary" icon="upload" busy={!!progress} onClick={() => input.current?.click()} aria-describedby="dn-upload-why">
        Upload X-rays or files
      </Button>
      <p id="dn-upload-why" className="explained__why">
        {progress ? `Uploading ${progress.done + 1 > progress.of ? progress.of : progress.done + 1} of ${progress.of}…` : "Photos, X-ray images and PDFs, up to 15 MB each."}
      </p>
    </div>
  );

  return (
    <div className="dn-stack">
      <div className="dn-tabhead">
        <p className="muted">X-rays, photos, reports and referral letters for {patient.data.name}.</p>
        {uploader}
      </div>
      {!files.length ? (
        <Card>
          <Empty icon="camera" title="No X-rays or files yet">
            <p>{canEdit ? "Upload X-ray images, intraoral photos, reports or referral letters. They stay with this patient's record." : "Files uploaded for this patient appear here."}</p>
          </Empty>
        </Card>
      ) : (
        <>
          {images.length > 0 && (
            <ul className="dn-thumbs" aria-label="Images">
              {images.map((f) => (
                <li key={f.id}>
                  <button type="button" className="dn-thumb" onClick={() => setViewing(f)} aria-label={`Open ${f.name}`}>
                    <img src={`/api/files/${f.id}`} alt="" loading="lazy" />
                  </button>
                  <p className="dn-thumb__name" title={f.name}>
                    {f.name}
                  </p>
                  <p className="dn-thumb__meta">{when(f)}</p>
                </li>
              ))}
            </ul>
          )}
          {others.length > 0 && (
            <Card title="Documents" pad={false}>
              <ul className="list dn-files">
                {others.map((f) => (
                  <li key={f.id}>
                    <span className="dn-files__icon" aria-hidden="true">
                      <Icon name="file" />
                    </span>
                    <div className="list__main">
                      <a className="list__title" href={`/api/files/${f.id}`} target="_blank" rel="noopener noreferrer">
                        {f.name}
                      </a>
                      <span className="list__sub">
                        {when(f)} · {size(f.size)}
                      </span>
                    </div>
                    <span className="list__end">
                      <a className="btn" data-variant="quiet" data-size="small" href={`/api/files/${f.id}?download=1`}>
                        <span className="btn__label">
                          <Icon name="download" />
                          Download
                        </span>
                      </a>
                      {canEdit && (
                        <Button size="small" variant="quiet" icon="trash" aria-label={`Delete ${f.name}`} onClick={() => setRemoving(f)}>
                          Delete
                        </Button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
      <Dialog open={!!viewing} onClose={() => setViewing(null)} title={viewing?.name ?? "File"} size="full">
        {viewing && (
          <div className="dialog__body">
            <img className="dn-viewer" src={`/api/files/${viewing.id}`} alt={viewing.name} />
            <div className="dialog__actions">
              {canEdit && (
                <Button
                  variant="quiet"
                  className="dialog__delete"
                  icon="trash"
                  onClick={() => {
                    setRemoving(viewing);
                  }}
                >
                  Delete
                </Button>
              )}
              <a className="btn" data-variant="secondary" href={`/api/files/${viewing.id}?download=1`}>
                <span className="btn__label">
                  <Icon name="download" />
                  Download
                </span>
              </a>
              <a className="btn" data-variant="secondary" href={`/api/files/${viewing.id}`} target="_blank" rel="noopener noreferrer">
                <span className="btn__label">
                  <Icon name="eye" />
                  Open full size
                </span>
              </a>
            </div>
          </div>
        )}
      </Dialog>
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Delete this file?"
        body={<p>{removing?.name} is removed from the patient's record and from storage. This can't be undone.</p>}
        confirmLabel="Delete file"
        danger
        busy={remove.isPending}
        onConfirm={async () => {
          if (!removing) return;
          try {
            await remove.mutateAsync(removing.id);
            toast("File deleted");
            if (viewing?.id === removing.id) setViewing(null);
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't delete the file.", "error");
          }
          setRemoving(null);
        }}
      />
    </div>
  );
}
