// One admission to the maternity home: the main actions at the top
// (discharge, move beds, take a deposit, record the birth), the discharge
// summary as the clinic's template fills it in (printable, and a doctor can
// change it), her bed, package and deposit, and the bills. The summary and
// the notes on how she came in are clinical, so the front desk, who admits,
// moves beds and takes deposits, doesn't see them.

import { useState } from "react";
import { createPortal } from "react-dom";
import { Link, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { useApi, useList } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { BrandMark } from "../../app/Layout.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, ErrorNote, Explained, KeyValues, Loading, PageHead, Status } from "../../components/ui.tsx";
import { DepositDialog, DischargeDialog, MoveBedDialog, useSaveSummary } from "./MaternityDialogs.tsx";
import { OutcomeDialog } from "./PregnancyDialogs.tsx";
import { Code, Facts, firstName, shortDate, statusesOf, useAccess, type Admission, type Invoice, type Preg, type Provider, type Service } from "./kit.tsx";
import "../clinic/clinic.css";
import "./obgyn.css";

const INVOICE_STATUSES = statusesOf("invoice");
const ADMISSION_STATUSES = statusesOf("admission");

interface AdmissionData {
  admission: Rec<Admission>;
  bed_label: string;
  reason_label: string;
  invoices: Rec<Invoice>[] | null;
  payments: Rec<{ receipt: string; invoice_id: string; date: string; amount: number; mode: string; note: string }>[] | null;
  summary: string;
}

export function AdmissionPage() {
  const { id = "" } = useParams();
  const boot = useBoot();
  const a = useAccess();
  const q = useApi<AdmissionData>(`/obgyn/admissions/${id}`);
  const preg = useApi<Rec<Preg>>(q.data?.admission.data.pregnancy_id ? `/r/pregnancy/${q.data.admission.data.pregnancy_id}` : null);
  const providers = useList<Provider>("provider", { limit: 100 });
  const services = useList<Service>("treatment", { limit: 300 });
  const [open, setOpen] = useState<null | "discharge" | "move" | "deposit" | "birth">(null);
  const back = { to: "/maternity", label: "Maternity home" };

  if (q.isLoading)
    return (
      <>
        <PageHead title="Admission" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Admission" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );

  const d = q.data;
  const ad = d.admission;
  const x = ad.data;
  const inNow = x.status === "admitted";
  const doctor = providers.data?.items.find((p) => p.id === x.doctor_id)?.data.name ?? "";
  const pkg = services.data?.items.find((t) => t.id === x.package_id);
  const p = preg.data?.data;
  const canBirth = a.pregnancyEdit && p?.status === "ongoing" && (x.reason === "delivery" || x.reason === "caesarean");
  const when = (at: string) => `${formatDate(at.slice(0, 10), { weekday: true, noYear: at.slice(0, 4) === boot.today.slice(0, 4) })} at ${formatTime(at)}`;

  const admissionCard = (
    <Card title="Admission">
      <KeyValues
        items={[
          ["IP no.", <Code key="ip" value={x.ip_no} label="IP number" />],
          ["Bed", d.bed_label],
          ["Reason", d.reason_label],
          ["Admitted", when(x.admitted_at)],
          ["Discharged", x.discharged_at ? when(x.discharged_at) : inNow ? "Still in" : null],
          ["Doctor", doctor || "Her own doctor"],
          ["Package", pkg ? `${pkg.data.name}, ${money(pkg.data.price)}` : "None"],
          ["Deposit taken", x.deposit ? money(x.deposit) : "None yet"],
          // How she came in is clinical: not for the front desk.
          ["Notes", a.clinical ? x.notes || null : null],
        ]}
      />
    </Card>
  );

  return (
    <>
      <PageHead
        back={back}
        title={
          <span className="og-title">
            {x.patient_name}
            <Status options={ADMISSION_STATUSES} value={x.status} />
          </span>
        }
        sub={
          <Facts
            items={[
              <Code key="ip" value={x.ip_no} label="IP number" />,
              d.bed_label,
              d.reason_label,
              inNow ? `Since ${when(x.admitted_at)}` : x.discharged_at ? `Discharged ${when(x.discharged_at)}` : null,
              <Link key="pt" to={`/patients/${x.patient_id}`}>
                Patient record
              </Link>,
            ]}
          />
        }
        actions={
          inNow ? (
            <>
              {a.maternityEdit && (
                <Button variant="primary" icon="check" onClick={() => setOpen("discharge")}>
                  Discharge her
                </Button>
              )}
              {canBirth && (
                <Button icon="check" onClick={() => setOpen("birth")}>
                  Record the birth
                </Button>
              )}
              {a.maternityEdit && (
                <Button icon="arrowRight" onClick={() => setOpen("move")}>
                  Move to another bed
                </Button>
              )}
              {a.billEdit && (
                <Button icon="rupee" onClick={() => setOpen("deposit")}>
                  Take a deposit
                </Button>
              )}
            </>
          ) : undefined
        }
      />

      {/*
        The discharge summary is clinical (her condition, medicines, advice): only roles that read
        consultations see it, as the main column, with the admission's facts beside it (first, on a
        narrow screen). For the front desk the admission itself is the main column.
      */}
      <div className={a.notes ? "og-preg og-preg--facts-first" : "og-preg"}>
        {a.notes ? <SummaryCard d={d} canEdit={a.notesEdit && !inNow} /> : admissionCard}
        <div className="og-stack">
          {a.notes && admissionCard}
          {p && preg.data && (
            <Card title="Her pregnancy">
              <KeyValues
                items={[
                  ["Antenatal no.", <Code key="anc" value={p.anc_no} label="antenatal number" />],
                  ["Status", p.status === "ongoing" ? "Ongoing" : p.status === "delivered" ? `Gave birth ${shortDate(p.outcome_on, boot.today)}` : "Ended early"],
                  ["Due date", p.edd ? formatDate(p.edd, { weekday: true }) : null],
                ]}
              />
              <Link to={`/pregnancies/${preg.data.id}`} className="og-cardlink">
                Open her pregnancy
              </Link>
            </Card>
          )}
          {d.invoices && (
            <Card title="Bills" sub="The package and anything billed for this stay.">
              {d.invoices.length ? (
                <ul className="list">
                  {d.invoices.map((inv) => {
                    const due = Math.max(0, (inv.amount ?? 0) - (inv.data.paid ?? 0));
                    return (
                      <li key={inv.id}>
                        <div className="list__main">
                          <Link to={`/billing/${inv.id}`} className="list__title">
                            {inv.data.number || "Draft bill"}
                          </Link>
                          <span className="list__sub">
                            {money(inv.amount ?? 0)}
                            {inv.data.paid ? `, ${money(inv.data.paid)} paid` : ""}
                            {due && inv.data.status !== "draft" ? `, ${money(due)} to pay` : ""}
                          </span>
                        </div>
                        <span className="list__end">
                          <Status options={INVOICE_STATUSES} value={inv.data.status} />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="muted">Nothing billed for this stay. Choosing a package bills it as a draft.</p>
              )}
              {!!d.payments?.length && (
                <div className="og-part og-gap">
                  <p className="og-part__title">Payments</p>
                  <ul className="list">
                    {d.payments.map((pay) => (
                      <li key={pay.id}>
                        <div className="list__main">
                          <span className="list__title">{money(pay.data.amount)}</span>
                          <span className="list__sub">
                            {shortDate(pay.data.date, boot.today)} · {pay.data.note || "Payment"} · {pay.data.receipt}
                          </span>
                        </div>
                        <span className="list__end">
                          <Badge>{pay.data.mode === "upi" ? "UPI" : pay.data.mode.charAt(0).toUpperCase() + pay.data.mode.slice(1)}</Badge>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      <DischargeDialog admission={open === "discharge" ? ad : null} onClose={() => setOpen(null)} />
      <MoveBedDialog admission={open === "move" ? ad : null} onClose={() => setOpen(null)} />
      <DepositDialog admission={open === "deposit" ? ad : null} onClose={() => setOpen(null)} />
      {canBirth && preg.data && <OutcomeDialog open={open === "birth"} onClose={() => setOpen(null)} pregnancy={{ id: preg.data.id, patient_name: x.patient_name }} />}
    </>
  );
}

function SummaryCard({ d, canEdit }: { d: AdmissionData; canEdit: boolean }) {
  const boot = useBoot();
  const toast = useToast();
  const x = d.admission.data;
  const inNow = x.status === "admitted";
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(d.summary);
  const save = useSaveSummary(d.admission.id);
  return (
    <Card
      title="Discharge summary"
      sub={inNow ? "As the clinic's template fills it in now. The doctor completes it when she's discharged." : "As saved when she was discharged."}
      actions={
        canEdit &&
        !editing && (
          <Button size="small" variant="quiet" icon="edit" onClick={() => setEditing(true)}>
            Change the summary
          </Button>
        )
      }
    >
      {editing ? (
        <form
          className="og-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await save.mutateAsync(text.trim());
              toast(`Discharge summary saved for ${firstName(x.patient_name)}`);
              setEditing(false);
            } catch (err) {
              toast(err instanceof Error ? err.message : "Couldn't save the summary.", "error");
            }
          }}
        >
          <label className="sr-only" htmlFor="og-summary-text">
            Discharge summary
          </label>
          <textarea id="og-summary-text" className="og-template" rows={20} value={text} maxLength={12000} onChange={(e) => setText(e.target.value)} />
          <div className="form-actions">
            <Button onClick={() => (setText(d.summary), setEditing(false))}>Cancel</Button>
            <Button type="submit" variant="primary" busy={save.isPending}>
              Save the summary
            </Button>
          </div>
        </form>
      ) : (
        <div className="og-stack">
          <Explained why={inNow ? "Prints just this summary, under the clinic's name, as it reads now. Print it again once she's discharged." : "Prints just this summary, under the clinic's name, for her to take home or for her records."}>
            {(db) => (
              <Button size="small" icon="print" aria-describedby={db} onClick={() => window.print()}>
                Print the summary
              </Button>
            )}
          </Explained>
          <pre className="og-summary">{d.summary}</pre>
        </div>
      )}
      {/* What prints: the summary as the clinic's template lays it out (it carries the clinic's name and address). */}
      {createPortal(
        <div className="og-print-sheet">
          <article className="paper">
            <div className="og-print-brand">
              <BrandMark size={40} />
              <strong>{boot.brand.name}</strong>
            </div>
            <pre className="og-summary">{d.summary}</pre>
          </article>
        </div>,
        document.body,
      )}
    </Card>
  );
}
