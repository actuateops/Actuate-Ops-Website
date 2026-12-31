// A client's details: their company, account manager and colour, the
// details bills use, the portal's welcome message and internal notes.
// Account managers and owners change them here; team members read them.
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Button, KeyValues } from "../../../components/ui.tsx";
import { EntityForm } from "../../../components/EntityForm.tsx";
import { useToast } from "../../../components/Toast.tsx";
import { ApiError, patch } from "../../../lib/api.ts";
import { useUserName } from "../../../lib/data.ts";
import { entity } from "../../../../shared/entities.ts";
import { optionLabel } from "../../../../shared/schema.ts";
import type { ClientData } from "./ClientPage.tsx";
const KEYS = ["name", "status", "industry", "city", "website", "manager", "colour", "email", "phone", "gstin", "address", "portal_welcome", "notes"];
export function DetailsTab({ data }: { data: ClientData }) {
  const def = entity("client")!;
  const qc = useQueryClient();
  const toast = useToast();
  const userName = useUserName();
  const start = () => Object.fromEntries(KEYS.map((k) => [k, data.client[k] ?? ""]));
  const [value, setValue] = useState<Record<string, unknown>>(start);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  if (!data.rights.clients)
    return (
      <div className="sx-details">
        <p className="sx-hint">Your role can see this client&apos;s details but not change them.</p>
        <KeyValues items={def.fields.filter((f) => KEYS.includes(f.key)).map((f) => [f.label, f.type === "select" ? optionLabel(f.options, data.client[f.key]) : f.type === "user" ? userName(String(data.client[f.key] ?? "")) : String(data.client[f.key] ?? "")])} />
      </div>
    );
  const changed = KEYS.some((k) => (value[k] ?? "") !== (data.client[k] ?? ""));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const r = await patch<{ client: ClientData["client"] }>(`/studio/clients/${data.client.id}`, value);
      qc.setQueryData<ClientData>(["api", `/studio/clients/${data.client.id}`], (d) => (d ? { ...d, client: r.client } : d));
      void qc.invalidateQueries({ queryKey: ["api"] });
      toast("The client's details were saved");
    } catch (err) {
      if (err instanceof ApiError && err.field) setErrors({ [err.field]: err.message });
      else toast(`Couldn't save: ${err instanceof Error ? err.message : "something went wrong."}`, "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="sx-details card" data-pad onSubmit={submit} noValidate>
      <p className="sx-hint">Bills use the email, phone, GSTIN and address. The welcome message shows at the top of the client&apos;s portal; internal notes stay with your team.</p>
      <EntityForm def={def} value={value} onChange={setValue} errors={errors} only={KEYS} />
      <div className="sx-details__actions">
        <Button onClick={() => (setValue(start()), setErrors({}))} disabled={!changed || busy}>
          Undo my changes
        </Button>
        <Button type="submit" variant="primary" busy={busy} disabled={!changed}>
          Save the details
        </Button>
      </div>
    </form>
  );
}
