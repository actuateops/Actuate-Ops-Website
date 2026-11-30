// A patient's clinical records: notes from each visit, prescriptions
// (printed on the clinic's paper, shared as a link or sent on WhatsApp)
// and consent forms the patient signs by typing their name.

import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate } from "../../../shared/dates.ts";
import { phone as fmtPhone } from "../../../shared/format.ts";
import { get, patch, post } from "../../lib/api.ts";
import { useAction } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { BrandMark } from "../../app/Layout.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, CopyButton, Empty, Note } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { labelOf, type Consent, type Patient, type Prescription, type Provider, type Visit } from "./kit.tsx";
import "../clinic/clinic.css";
import "./dental.css";

type ProviderOf = (id: string) => Rec<Provider> | undefined;
const shortDate = (d: string, today: string) => formatDate(d, { noYear: d.slice(0, 4) === today.slice(0, 4) });

// ---------- Clinical notes ----------

export function ClinicalNotes({ patient, visits, providerOf, canEdit }: { patient: Rec<Patient>; visits: Rec<Visit>[]; providerOf: ProviderOf; canEdit: boolean }) {
  const boot = useBoot();
  const [open, setOpen] = useState<string | "new" | null>(null);
  const sorted = [...visits].sort((a, b) => b.data.date.localeCompare(a.data.date) || b.created_at.localeCompare(a.created_at));
  return (
    <div className="dn-stack">
      <div className="dn-tabhead">
        <p className="muted">What the patient came in with, what was found and what was done, visit by visit.</p>
        {canEdit && (
          <Button variant="primary" icon="plus" onClick={() => setOpen("new")}>
            Add clinical note
          </Button>
        )}
      </div>
      {!sorted.length ? (
        <Card>
          <Empty icon="file" title="No clinical notes yet" action={canEdit ? <Button icon="plus" onClick={() => setOpen("new")}>Add clinical note</Button> : undefined}>
            <p>Add a note after each visit: the complaint, what you found and what you did.</p>
          </Empty>
        </Card>
      ) : (
        <ol className="dn-notes">
          {sorted.map((v) => {
            const dentist = providerOf(v.data.provider_id);
            return (
              <li key={v.id} className="card dn-note" data-pad>
                <header className="dn-note__head">
                  <div>
                    <p className="dn-note__date">
                      {formatDate(v.data.date, { weekday: true, noYear: v.data.date.slice(0, 4) === boot.today.slice(0, 4) })}
                      {dentist ? ` · ${dentist.data.name}` : ""}
                    </p>
                    <h3 className="dn-note__title">{v.data.complaint}</h3>
                  </div>
                  {canEdit && (
                    <Button size="small" variant="quiet" icon="edit" onClick={() => setOpen(v.id)} aria-label={`Edit the note from ${formatDate(v.data.date)}`}>
                      Edit
                    </Button>
                  )}
                </header>
                {v.data.findings && (
                  <div className="dn-note__part">
                    <p className="dn-subhead">Findings</p>
                    <p>{v.data.findings}</p>
                  </div>
                )}
                {!!v.data.procedures?.length && (
                  <div className="dn-note__part">
                    <p className="dn-subhead">Done at this visit</p>
                    <ul className="dn-note__done">
                      {v.data.procedures.map((p, i) => (
                        <li key={p.id ?? i}>
                          {p.tooth && <span className="dn-toothtag">{p.tooth}</span>}
                          {p.desc}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {v.data.notes && (
                  <div className="dn-note__part">
                    <p className="dn-subhead">Notes</p>
                    <p>{v.data.notes}</p>
                  </div>
                )}
                {v.data.next && (
                  <p className="dn-note__next">
                    <Icon name="calendar" />
                    Next visit: {v.data.next}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <RecordDialog
        entity="visit"
        id={open && open !== "new" ? open : null}
        open={!!open}
        onClose={() => setOpen(null)}
        title={open === "new" ? `Clinical note for ${patient.data.name}` : "Change clinical note"}
        initial={open === "new" ? { patient_id: patient.id, date: boot.today, provider_id: boot.me?.link_id ?? "" } : undefined}
        exclude={["patient_id"]}
        saveLabel={open === "new" ? "Add clinical note" : undefined}
      />
    </div>
  );
}

// ---------- Prescriptions ----------

export function Prescriptions({ patient, prescriptions, providerOf, canEdit, age }: { patient: Rec<Patient>; prescriptions: Rec<Prescription>[]; providerOf: ProviderOf; canEdit: boolean; age: number | null }) {
  const boot = useBoot();
  const [open, setOpen] = useState<string | "new" | null>(null);
  const [printing, setPrinting] = useState<Rec<Prescription> | null>(null);
  const sorted = [...prescriptions].sort((a, b) => b.data.date.localeCompare(a.data.date) || b.created_at.localeCompare(a.created_at));
  return (
    <div className="dn-stack">
      <div className="dn-tabhead">
        <p className="muted">Print a prescription on the clinic's paper, copy a link the patient can open without signing in, or send it to their phone on WhatsApp.</p>
        {canEdit && (
          <Button variant="primary" icon="plus" onClick={() => setOpen("new")}>
            New prescription
          </Button>
        )}
      </div>
      {!sorted.length ? (
        <Card>
          <Empty icon="file" title="No prescriptions yet" action={canEdit ? <Button icon="plus" onClick={() => setOpen("new")}>New prescription</Button> : undefined}>
            <p>Write one here and print it, or send it to the patient on WhatsApp.</p>
          </Empty>
        </Card>
      ) : (
        sorted.map((rx) => <RxCard key={rx.id} rx={rx} patient={patient} dentist={providerOf(rx.data.provider_id)} canEdit={canEdit} onEdit={() => setOpen(rx.id)} onPrint={() => setPrinting(rx)} />)
      )}
      <RecordDialog
        entity="prescription"
        id={open && open !== "new" ? open : null}
        open={!!open}
        onClose={() => setOpen(null)}
        title={open === "new" ? `Prescription for ${patient.data.name}` : "Change prescription"}
        initial={open === "new" ? { patient_id: patient.id, provider_id: boot.me?.link_id ?? "", date: boot.today } : undefined}
        exclude={["patient_id"]}
        saveLabel={open === "new" ? "Save prescription" : undefined}
        intro={patient.data.alert || patient.data.allergies?.length ? <AlertLine patient={patient.data} /> : undefined}
      />
      <Dialog open={!!printing} onClose={() => setPrinting(null)} title="Print prescription" size="large">
        {printing && (
          <div className="dialog__body">
            <RxPaper rx={printing} patient={patient.data} dentist={providerOf(printing.data.provider_id)} age={age} />
            {createPortal(
              <div className="dn-print-sheet">
                <RxPaper rx={printing} patient={patient.data} dentist={providerOf(printing.data.provider_id)} age={age} />
              </div>,
              document.body,
            )}
            <div className="dialog__actions">
              <Button onClick={() => setPrinting(null)}>Close</Button>
              <Button variant="primary" icon="print" onClick={() => window.print()}>
                Print
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

function AlertLine({ patient }: { patient: Patient }) {
  return (
    <Note tone="bad" icon="alert">
      {patient.alert && (
        <p>
          <strong>Medical alert:</strong> {patient.alert}
        </p>
      )}
      {!!patient.allergies?.length && (
        <p>
          <strong>Allergies:</strong> {patient.allergies.join(", ")}
        </p>
      )}
    </Note>
  );
}

function RxCard({ rx, patient, dentist, canEdit, onEdit, onPrint }: { rx: Rec<Prescription>; patient: Rec<Patient>; dentist: Rec<Provider> | undefined; canEdit: boolean; onEdit: () => void; onPrint: () => void }) {
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const [link, setLink] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);
  const send = useAction(() => post<{ ok: boolean; conversation_id: string; link: string }>(`/dental/prescriptions/${rx.id}/send`, {}));
  const first = patient.data.name.split(/\s+/)[0] ?? patient.data.name;

  const getLink = async () => {
    setLinking(true);
    try {
      const r = await get<{ link: string }>(`/dental/prescriptions/${rx.id}/link`);
      setLink(r.link);
      try {
        await navigator.clipboard.writeText(r.link);
        toast("Link copied. It opens without signing in.");
      } catch {
        // the link is shown with its own copy button
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't make the link.", "error");
    } finally {
      setLinking(false);
    }
  };

  const sendIt = async () => {
    try {
      const r = await send.mutateAsync(undefined);
      const open = can("messages") ? { label: "Open chat", run: () => nav(`/messages/${r.conversation_id}`) } : undefined;
      if (r.ok) toast(`Sent to ${first} on WhatsApp`, "info", open);
      else toast("WhatsApp couldn't deliver it. The chat shows what happened.", "error", open);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't send it.", "error");
    }
  };

  const items = rx.data.items ?? [];
  return (
    <Card
      className="dn-rxcard"
      title={`Prescription, ${shortDate(rx.data.date, boot.today)}`}
      sub={dentist ? dentist.data.name : undefined}
      actions={
        <>
          <Button size="small" icon="print" onClick={onPrint}>
            Print
          </Button>
          <Button size="small" icon="link" busy={linking} onClick={() => void getLink()}>
            Copy link
          </Button>
          {canEdit && (
            <Button size="small" icon="send" busy={send.isPending} disabled={!patient.data.phone} title={patient.data.phone ? undefined : "Add the patient's mobile number first"} onClick={() => void sendIt()}>
              Send on WhatsApp
            </Button>
          )}
          {canEdit && (
            <Button size="small" variant="quiet" icon="edit" onClick={onEdit} aria-label={`Edit the prescription from ${formatDate(rx.data.date)}`}>
              Edit
            </Button>
          )}
        </>
      }
    >
      {items.length ? (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Medicines</caption>
            <thead>
              <tr>
                <th scope="col">Medicine</th>
                <th scope="col">Dose</th>
                <th scope="col">How often</th>
                <th scope="col" data-align="end">
                  Days
                </th>
                <th scope="col">Instructions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((m, i) => (
                <tr key={m.id ?? i}>
                  <td data-label="Medicine" className="dn-strong">
                    {m.drug}
                  </td>
                  <td data-label="Dose">{m.dose}</td>
                  <td data-label="How often">{m.frequency}</td>
                  <td data-label="Days" data-align="end" className="num">
                    {m.days ?? ""}
                  </td>
                  <td data-label="Instructions">{m.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">No medicines on this prescription.</p>
      )}
      {rx.data.advice && (
        <p className="dn-rxcard__advice">
          <span className="dn-subhead">Advice</span>
          {rx.data.advice}
        </p>
      )}
      {link && (
        <div className="dn-linkrow">
          <label className="sr-only" htmlFor={`link-${rx.id}`}>
            Link to this prescription
          </label>
          <input id={`link-${rx.id}`} readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          <CopyButton value={link} label="Copy link" />
        </div>
      )}
    </Card>
  );
}

/** The prescription on the clinic's paper, for the screen and for printing. */
export function RxPaper({ rx, patient, dentist, age }: { rx: Rec<Prescription>; patient: Patient; dentist: Rec<Provider> | undefined; age: number | null }) {
  const boot = useBoot();
  const biz = boot.business;
  const address = biz.address && biz.city && !biz.address.includes(biz.city) ? `${biz.address}, ${biz.city}` : biz.address || biz.city;
  const who = [age !== null ? `${age} years` : "", labelOf("patient", "gender", patient.gender)].filter(Boolean).join(", ");
  const specialty = dentist ? labelOf("provider", "specialty", dentist.data.specialty) : "";
  return (
    <article className="paper dn-rx">
      <header className="paper__head">
        <div className="paper__from">
          <BrandMark size={44} />
          <div>
            <h2>{boot.brand.name}</h2>
            {address && <p className="small muted">{address}</p>}
            <p className="small muted">{[fmtPhone(biz.phone), biz.email].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <div className="paper__doc">
          <h1>Prescription</h1>
          <p>{formatDate(rx.data.date, { long: true })}</p>
        </div>
      </header>
      <div className="paper__parties">
        <div>
          <p className="paper__label">Patient</p>
          <p className="dn-strong">{patient.name}</p>
          {who && <p>{who}</p>}
          {patient.code && <p className="muted">Patient no. {patient.code}</p>}
        </div>
        <div>
          <p className="paper__label">Dentist</p>
          <p className="dn-strong">{dentist?.data.name ?? ""}</p>
          {specialty && <p>{specialty}</p>}
          {dentist?.data.reg_no && <p className="muted">Registration no. {dentist.data.reg_no}</p>}
        </div>
      </div>
      {(patient.alert || !!patient.allergies?.length) && (
        <p className="dn-rx__alert">
          {patient.alert && <>Medical alert: {patient.alert}. </>}
          {!!patient.allergies?.length && <>Allergies: {patient.allergies.join(", ")}.</>}
        </p>
      )}
      <p className="dn-rx__symbol" aria-hidden="true">
        ℞
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Medicine</th>
            <th scope="col">Dose</th>
            <th scope="col">How often</th>
            <th scope="col" data-align="end">
              Days
            </th>
            <th scope="col">Instructions</th>
          </tr>
        </thead>
        <tbody>
          {(rx.data.items ?? []).map((m, i) => (
            <tr key={m.id ?? i}>
              <td>
                <strong>{m.drug}</strong>
              </td>
              <td>{m.dose}</td>
              <td>{m.frequency}</td>
              <td data-align="end">{m.days ?? ""}</td>
              <td>{m.notes}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rx.data.advice && (
        <div>
          <p className="paper__label">Advice</p>
          <p>{rx.data.advice}</p>
        </div>
      )}
      <footer className="paper__foot">
        <span>{boot.brand.name}</span>
        <span className="dn-rx__sign">{dentist?.data.name ?? "Dentist's signature"}</span>
      </footer>
    </article>
  );
}

// ---------- Consent forms ----------

const FORMS: { key: string; form: string; text: (clinic: string) => string }[] = [
  {
    key: "rct",
    form: "Root canal treatment",
    text: (c) =>
      `I agree to root canal treatment at ${c}.\n\nThe dentist has explained that root canal treatment removes the infected or inflamed nerve from inside the tooth, cleans the canals and seals them. It usually takes one to three visits, and the tooth may need a crown afterwards to protect it.\n\nI understand the risks. They include pain or swelling for a few days, a small instrument breaking inside a canal, the tooth cracking, and the treatment not working, in which case the tooth may need the treatment again, surgery or removal.\n\nThe other options, including removing the tooth or doing nothing, and the cost have been explained to me. I have told the dentist about my health and the medicines I take, and I have been able to ask questions.`,
  },
  {
    key: "extraction",
    form: "Tooth removal (extraction)",
    text: (c) =>
      `I agree to have a tooth removed at ${c}.\n\nThe dentist has explained why the tooth needs to come out and what happens during the procedure, which is done under local anaesthetic.\n\nI understand the risks. They include pain, swelling and bruising, bleeding, infection or a dry socket, damage to nearby teeth or fillings, a small piece of root being left behind, and, rarely, numbness of the lip, chin or tongue that can last for some time.\n\nI will follow the aftercare advice I have been given. I have told the dentist about my health and the medicines I take, including any blood thinners, and I have been able to ask questions. The other options and the cost have been explained to me.`,
  },
  {
    key: "implant",
    form: "Dental implant",
    text: (c) =>
      `I agree to have a dental implant placed at ${c}.\n\nThe dentist has explained that a titanium post is placed in the jawbone under local anaesthetic, and that a crown is fitted on it once the bone has healed, usually after three to six months.\n\nI understand the risks. They include pain and swelling, infection, bleeding, the implant not joining with the bone and having to be removed, damage to nearby teeth, and, rarely, numbness of the lip, chin or tongue, or problems with the sinus for upper implants. Smoking, diabetes and poor cleaning make an implant more likely to fail.\n\nThe other options, such as a bridge or a denture, and the full cost have been explained to me. I have told the dentist about my health and the medicines I take, and I have been able to ask questions.`,
  },
  {
    key: "whitening",
    form: "Teeth whitening",
    text: (c) =>
      `I agree to teeth whitening at ${c}.\n\nThe dentist has explained how whitening works and how many sessions it may take, and that results vary from person to person and fade over time.\n\nI understand that my teeth and gums may be sensitive for a few days, and that whitening does not change the colour of crowns, veneers or fillings, which may need replacing to match.\n\nThe cost has been explained to me. I have told the dentist about my health, any allergies and whether I am pregnant, and I have been able to ask questions.`,
  },
];

export function ConsentForms({ patient, consents, canEdit }: { patient: Rec<Patient>; consents: Rec<Consent>[]; canEdit: boolean }) {
  const boot = useBoot();
  const [creating, setCreating] = useState(false);
  const [signing, setSigning] = useState<Rec<Consent> | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const sorted = [...consents].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return (
    <div className="dn-stack">
      <div className="dn-tabhead">
        <p className="muted">The patient reads the form and signs by typing their name. Signed forms are kept with the date.</p>
        {canEdit && (
          <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
            New consent form
          </Button>
        )}
      </div>
      {!sorted.length ? (
        <Card>
          <Empty icon="checklist" title="No consent forms yet" action={canEdit ? <Button icon="plus" onClick={() => setCreating(true)}>New consent form</Button> : undefined}>
            <p>Start from a ready form for root canals, extractions, implants or whitening, and change anything before the patient signs.</p>
          </Empty>
        </Card>
      ) : (
        <Card pad={false}>
          <ul className="dn-consents">
            {sorted.map((c) => (
              <li key={c.id}>
                <div className="dn-consents__row">
                  <div className="list__main">
                    <span className="list__title">{c.data.form}</span>
                    <span className="list__sub">
                      {c.data.signed_name ? (
                        <>
                          Signed by {c.data.signed_name}
                          {c.data.signed_on ? ` on ${shortDate(c.data.signed_on, boot.today)}` : ""}
                        </>
                      ) : (
                        "Waiting for the patient to sign"
                      )}
                    </span>
                  </div>
                  <span className="list__end">
                    {c.data.signed_name ? (
                      <Badge tone="good" dot>
                        Signed
                      </Badge>
                    ) : (
                      <Badge tone="warn" dot>
                        Not signed
                      </Badge>
                    )}
                    <Button size="small" variant="quiet" className="dn-readtoggle" aria-expanded={reading === c.id} onClick={() => setReading(reading === c.id ? null : c.id)}>
                      {reading === c.id ? "Hide the form" : "Read the form"}
                    </Button>
                    {canEdit && !c.data.signed_name && (
                      <Button size="small" icon="edit" onClick={() => setSigning(c)}>
                        Sign now
                      </Button>
                    )}
                  </span>
                </div>
                {reading === c.id && <div className="dn-consent-text">{c.data.text}</div>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Dialog open={creating} onClose={() => setCreating(false)} title="New consent form" size="large">
        {creating && <ConsentForm patient={patient} onClose={() => setCreating(false)} />}
      </Dialog>
      <Dialog open={!!signing} onClose={() => setSigning(null)} title={signing ? `Sign: ${signing.data.form}` : "Sign"} size="large">
        {signing && <ConsentForm patient={patient} existing={signing} onClose={() => setSigning(null)} />}
      </Dialog>
    </div>
  );
}

export function ConsentForm({ patient, existing, onClose }: { patient: Rec<Patient>; existing?: Rec<Consent>; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const clinic = boot.brand.name;
  const [kind, setKind] = useState(FORMS[0]!.key);
  const [form, setForm] = useState(existing?.data.form ?? FORMS[0]!.form);
  const [text, setText] = useState(existing?.data.text ?? FORMS[0]!.text(clinic));
  const [name, setName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signingNow, setSigningNow] = useState(false);
  const save = useAction((b: Record<string, unknown>) => (existing ? patch<Rec<Consent>>(`/r/consent/${existing.id}`, b) : post<Rec<Consent>>("/r/consent", b)));

  const choose = (key: string) => {
    setKind(key);
    const f = FORMS.find((x) => x.key === key);
    if (f) {
      setForm(f.form);
      setText(f.text(clinic));
    } else {
      setForm("");
      setText("");
    }
  };

  const submit = async (sign: boolean) => {
    setError(null);
    if (!existing && (!form.trim() || !text.trim())) return setError("Give the form a name and its text.");
    if (sign && !name.trim()) return setError("Type the full name to sign.");
    if (sign && !agreed) return setError("Tick the box to confirm the form was read and agreed.");
    setSigningNow(sign);
    try {
      const signed = sign ? { signed_name: name.trim(), signed_on: boot.today } : {};
      await save.mutateAsync(existing ? signed : { patient_id: patient.id, form: form.trim(), text: text.trim(), ...signed });
      toast(sign ? `Signed by ${name.trim()}` : "Consent form saved. It's waiting to be signed.");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the form.");
    }
  };

  return (
    <form
      className="dialog__body"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(true);
      }}
    >
      {existing ? (
        <div className="dn-consent-text" tabIndex={0} aria-label="The consent form">
          {existing.data.text}
        </div>
      ) : (
        <div className="form-grid">
            <div className="field">
              <label className="field__label" htmlFor={`${base}-kind`}>
                Start from
              </label>
              <select id={`${base}-kind`} value={kind} onChange={(e) => choose(e.target.value)}>
                {FORMS.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.form}
                  </option>
                ))}
                <option value="blank">A blank form</option>
              </select>
            </div>
            <div className="field">
              <label className="field__label" htmlFor={`${base}-form`}>
                Form name
              </label>
              <input id={`${base}-form`} value={form} maxLength={200} onChange={(e) => setForm(e.target.value)} />
            </div>
            <div className="field" data-wide>
              <label className="field__label" htmlFor={`${base}-text`}>
                What the patient agrees to
              </label>
              <textarea id={`${base}-text`} rows={10} value={text} maxLength={12000} onChange={(e) => setText(e.target.value)} aria-describedby={`${base}-text-hint`} />
              <p className="field__hint" id={`${base}-text-hint`}>
                A ready text to start from. Add the tooth and anything specific to this patient, and change anything before they sign.
              </p>
            </div>
        </div>
      )}
      <div className="dn-sign">
        <p className="dn-subhead">Patient's signature</p>
        <div className="field">
          <label className="field__label" htmlFor={`${base}-name`}>
            Full name, typed by the patient
          </label>
          <input id={`${base}-name`} value={name} autoComplete="off" placeholder="Type the full name" onChange={(e) => setName(e.target.value)} aria-describedby={`${base}-name-hint`} />
          <p className="field__hint" id={`${base}-name-hint`}>
            For a child, a parent or guardian types their own name. It's saved with today's date, {formatDate(boot.today)}.
          </p>
        </div>
        <label className="check">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>I have read this form, my questions have been answered, and I agree to the treatment.</span>
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        {!existing && (
          <Button busy={save.isPending && !signingNow} disabled={save.isPending} onClick={() => void submit(false)}>
            Save to sign later
          </Button>
        )}
        <Button type="submit" variant="primary" busy={save.isPending && signingNow} disabled={save.isPending}>
          Sign and save
        </Button>
      </div>
    </form>
  );
}
