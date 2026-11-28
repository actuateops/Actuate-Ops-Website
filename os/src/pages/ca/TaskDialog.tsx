// Add or change a task. Like the shared record dialog, with one more field
// at the top: the client the task is for (kept as the task's parent, so it
// shows on the client's page too).

import { useEffect, useId, useState } from "react";
import type { Rec } from "../../../shared/schema.ts";
import { entity } from "../../../shared/entities.ts";
import { ApiError } from "../../lib/api.ts";
import { useDeleteRec, useRec, useSaveRec } from "../../lib/data.ts";
import { ConfirmDialog, Dialog } from "../../components/Dialog.tsx";
import { EntityForm } from "../../components/EntityForm.tsx";
import { Field, RefPicker } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, Loading } from "../../components/ui.tsx";
import type { Task } from "./common.tsx";

export function TaskDialog({ open, onClose, id, clientId = "", initial, onSaved }: { open: boolean; onClose: () => void; id?: string | null; clientId?: string; initial?: Record<string, unknown>; onSaved?: (r: Rec<Task>) => void }) {
  const def = entity("task")!;
  const existing = useRec<Task>("task", open && id ? id : null);
  const [value, setValue] = useState<Record<string, unknown>>({});
  const [client, setClient] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const save = useSaveRec<Task>("task");
  const remove = useDeleteRec("task");
  const toast = useToast();
  const pick = useId();

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError(null);
    if (!id) {
      setValue({ ...initial });
      setClient(clientId);
    }
  }, [open, id]); // eslint-disable-line
  useEffect(() => {
    if (!open || !id || !existing.data) return;
    const d = existing.data.data;
    setValue({ ...(d as unknown as Record<string, unknown>) });
    setClient(d.parent_entity === "client" || !d.parent_entity ? (d.parent_id ?? "") : "");
  }, [open, id, existing.data]); // eslint-disable-line

  const submit = async () => {
    setErrors({});
    setFormError(null);
    const data: Record<string, unknown> = { ...value };
    delete data.parent_name;
    Object.assign(data, client ? { parent_entity: "client", parent_id: client } : { parent_entity: "", parent_id: "" });
    try {
      const r = await save.mutateAsync({ id: id ?? null, data });
      toast(id ? "Task saved" : "Task added");
      onSaved?.(r);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.field && def.fields.some((f) => f.key === err.field)) setErrors({ [err.field]: err.message });
      else setFormError(err instanceof Error ? err.message : "Couldn't save the task.");
    }
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} title={id ? "Change task" : "New task"} size="large">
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
            <div className="form-grid">
              <Field label="Client" id={pick} hint="Who the work is for. Leave it empty for the firm's own work." wide>
                <RefPicker id={pick} entity="client" value={client} onChange={(v) => setClient(v)} describedBy={`${pick}-hint`} />
              </Field>
            </div>
            <EntityForm def={def} value={value} onChange={setValue} errors={errors} exclude={["parent_name"]} />
            {formError && (
              <p className="form-error" role="alert">
                {formError}
              </p>
            )}
            <div className="dialog__actions">
              {id && (
                <Button variant="quiet" className="dialog__delete" icon="trash" onClick={() => setConfirm(true)}>
                  Delete
                </Button>
              )}
              <Button onClick={onClose}>Cancel</Button>
              <Button type="submit" variant="primary" busy={save.isPending}>
                {id ? "Save changes" : "Add task"}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Delete this task?"
        body={<p>It disappears from the board and the client's page. The history in the audit log stays.</p>}
        confirmLabel="Delete task"
        danger
        busy={remove.isPending}
        onConfirm={async () => {
          try {
            await remove.mutateAsync(id!);
            toast("Task deleted");
            setConfirm(false);
            onClose();
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't delete the task.", "error");
            setConfirm(false);
          }
        }}
      />
    </>
  );
}
