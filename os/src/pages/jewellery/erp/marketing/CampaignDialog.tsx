// Writing a campaign (a new draft, or changing one): its name, who gets it,
// the words and the link, with the live count of who it reaches and the
// message exactly as it goes out beside it. Saving keeps it as a draft;
// sending or scheduling is on the campaign's own page.
import { useEffect, useId, useState } from "react";
import { useNavigate } from "react-router";
import { plural } from "../../../../../shared/format.ts";
import { patch, post } from "../../../../lib/api.ts";
import { useAction, useApi } from "../../../../lib/data.ts";
import { Dialog } from "../../../../components/Dialog.tsx";
import { Field, Select } from "../../../../components/fields.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Button, Loading } from "../../../../components/ui.tsx";
import { PhonePreview } from "./PhonePreview.tsx";
import type { LinkKind, Preview, Summary } from "./types.ts";

export interface Draft {
  name: string;
  segment: string;
  text: string;
  link: LinkKind;
}

const BLANK: Draft = { name: "", segment: "all_ok", text: "", link: "shop" };

/** The preview, a moment after typing stops. */
function useLivePreview(d: Draft, open: boolean) {
  const [p, setP] = useState<Preview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    const t = setTimeout(() => {
      post<Preview>("/jewellery/marketing/preview", { ...d, text: d.text.trim().length >= 10 ? d.text : "your message goes here, in one paragraph." }).then(
        (r) => live && (setP(r), setErr(null)),
        (e: unknown) => live && setErr(e instanceof Error ? e.message : "Couldn't show the preview."),
      );
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [d.segment, d.text, d.link, open]); // eslint-disable-line react-hooks/exhaustive-deps
  return { p, err };
}

export function CampaignDialog({ open, onClose, id, initial }: { open: boolean; onClose: () => void; id?: string; initial?: Partial<Draft> }) {
  const base = useId();
  const nav = useNavigate();
  const toast = useToast();
  const meta = useApi<Summary>(open ? "/jewellery/marketing/summary" : null, { staleTime: 60_000 });
  const [d, setD] = useState<Draft>({ ...BLANK, ...initial });
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setD({ ...BLANK, ...initial });
      setError(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((cur) => ({ ...cur, [k]: v }));
  const { p, err } = useLivePreview(d, open);
  const save = useAction(() => (id ? patch(`/jewellery/marketing/campaigns/${id}`, d) : post<{ id: string }>("/jewellery/marketing/campaigns", d)));
  const segments = meta.data?.segments ?? [];
  const about = segments.find((s) => s.value === d.segment)?.about;
  const max = meta.data?.max_text ?? 700;
  const length = d.text.replace(/\s+/g, " ").trim().length;
  return (
    <Dialog open={open} onClose={onClose} title={id ? "Change the campaign" : "New campaign"} description="It's saved as a draft. You send it, or schedule it, from its page after checking who gets it." size="large">
      {meta.isLoading ? (
        <Loading />
      ) : (
        <form
          className="dialog__body"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            try {
              const r = (await save.mutateAsync(undefined)) as { id?: string; campaign?: { id: string } };
              toast(id ? "Campaign saved" : "Draft saved");
              onClose();
              if (!id && r.id) nav(`/campaigns/${r.id}`);
            } catch (x) {
              setError(x instanceof Error ? x.message : "Couldn't save it.");
            }
          }}
        >
          <div className="mk-editor">
            <div className="form-grid mk-editor__form">
              <Field label="Name" id={`${base}-n`} required hint="For your team; customers don't see it." wide>
                <input id={`${base}-n`} value={d.name} maxLength={120} onChange={(e) => set("name", e.target.value)} placeholder="New polki pieces" required />
              </Field>
              <Field label="Who gets it" id={`${base}-s`} required hint={about} wide>
                <Select id={`${base}-s`} value={d.segment} options={segments} onChange={(v) => set("segment", v)} required />
              </Field>
              <Field label="What it says" id={`${base}-t`} required wide hint={`It follows "Hello" and their first name, so start in lower case. One paragraph: line breaks become spaces. ${length} of ${max} characters.`}>
                <textarea id={`${base}-t`} rows={5} value={d.text} maxLength={max + 50} onChange={(e) => set("text", e.target.value)} placeholder="our new polki pieces are in the studio, priced at the day's rate." required />
              </Field>
              <Field label="Link to open" id={`${base}-l`} wide hint={d.link === "me" ? "Each customer gets the link to their own page: orders, plans, bills and points." : d.link === "consult" ? "The website's design page, where they book a consultation." : d.link === "shop" ? "The online shop on the website." : "The message goes without a link."}>
                <Select id={`${base}-l`} value={d.link} options={meta.data?.links ?? []} onChange={(v) => set("link", v as LinkKind)} required />
              </Field>
            </div>
            <div className="mk-editor__preview" aria-live="polite">
              <p className="mk-reach">
                {p ? (
                  <>
                    <strong>{plural(p.count, "customer")}</strong> {p.count === 1 ? "gets" : "get"} it now{p.sample.length ? `: ${p.sample.join(", ")}${p.count > p.sample.length ? " and more" : ""}` : ""}.
                  </>
                ) : (
                  <span className="muted">Working out who gets it…</span>
                )}
              </p>
              {p && p.left_out > 0 && <p className="muted small">{plural(p.left_out, "other customer")} in this group haven't said yes to offers, have no mobile number or replied STOP, so they're left out.</p>}
              {err ? <p className="form-error">{err}</p> : p ? <PhonePreview text={p.text} to={p.to} template={p.template} /> : null}
            </div>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" busy={save.isPending}>
              {id ? "Save the changes" : "Save the draft"}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
