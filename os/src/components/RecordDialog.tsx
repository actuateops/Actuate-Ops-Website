// Add or change one record in a dialog. Problems the server finds show
// beside the field they're about.

import { useEffect, useState, type ReactNode } from "react";
import type { Rec } from "../../shared/schema.ts";
import { entity as entityDef } from "../../shared/entities.ts";
import { ApiError } from "../lib/api.ts";
import { useDeleteRec, useRec, useSaveRec } from "../lib/data.ts";
import { ConfirmDialog, Dialog } from "./Dialog.tsx";
import { EntityForm } from "./EntityForm.tsx";
import { useToast } from "./Toast.tsx";
import { Button, Loading } from "./ui.tsx";

export function RecordDialog<T = Record<string, unknown>>({
  entity,
  id,
  initial,
  open,
  onClose,
  onSaved,
  title,
  only,
  exclude,
  canDelete = true,
  intro,
  saveLabel,
}: {
  entity: string;
  id?: string | null;
  initial?: Record<string, unknown>;
  open: boolean;
  onClose: () => void;
  onSaved?: (r: Rec<T>) => void;
  title?: string;
  only?: string[];
  exclude?: string[];
  canDelete?: boolean;
  intro?: ReactNode;
  saveLabel?: string;
}) {
  const def = entityDef(entity)!;
  const existing = useRec(entity, open && id ? id : null);
  const [value, setValue] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const save = useSaveRec<T>(entity);
  const remove = useDeleteRec(entity);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError(null);
    if (!id) setValue({ ...initial });
    // Reset only when the dialog opens or switches record.
  }, [open, id]);
  useEffect(() => {
    if (open && id && existing.data) setValue({ ...(existing.data.data as Record<string, unknown>), ...initial });
  }, [open, id, existing.data]);

  const submit = async () => {
    setErrors({});
    setFormError(null);
    try {
      const r = await save.mutateAsync({ id: id ?? null, data: value });
      toast(id ? `${def.label} saved` : `${def.label} added`);
      onSaved?.(r);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.field && def.fields.some((f) => f.key === err.field)) setErrors({ [err.field]: err.message });
      else setFormError(err instanceof Error ? err.message : "Couldn't save.");
    }
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} title={title ?? (id ? `Change ${def.label.toLowerCase()}` : `New ${def.label.toLowerCase()}`)} size="large">
        {id && existing.isLoading ? (
          <Loading />
        ) : (
          <form
            className="dialog__body"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {intro && <div className="dialog__intro">{intro}</div>}
            <EntityForm def={def} value={value} onChange={setValue} errors={errors} only={only} exclude={exclude} />
            {formError && (
              <p className="form-error" role="alert">
                {formError}
              </p>
            )}
            <div className="dialog__actions">
              {id && canDelete && (
                <Button variant="quiet" className="dialog__delete" icon="trash" onClick={() => setConfirm(true)}>
                  Delete
                </Button>
              )}
              <Button onClick={onClose}>Cancel</Button>
              <Button type="submit" variant="primary" busy={save.isPending}>
                {saveLabel ?? (id ? "Save changes" : `Add ${def.label.toLowerCase()}`)}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={`Delete this ${def.label.toLowerCase()}?`}
        body={<p>It disappears from lists and reports. The history in the audit log stays.</p>}
        confirmLabel={`Delete ${def.label.toLowerCase()}`}
        danger
        busy={remove.isPending}
        onConfirm={async () => {
          try {
            await remove.mutateAsync(id!);
            toast(`${def.label} deleted`);
            setConfirm(false);
            onClose();
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't delete it.", "error");
            setConfirm(false);
          }
        }}
      />
    </>
  );
}
