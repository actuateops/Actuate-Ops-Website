// A prescription the patient opens from WhatsApp, to show at the chemist or
// print.

import { useParams } from "react-router";
import { formatDate } from "../../../shared/dates.ts";
import { phone } from "../../../shared/format.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { entityOf } from "../../../shared/entities.ts";
import { Avatar, brandLetters, Button } from "../../components/ui.tsx";
import { PublicShell, PublicState, usePublic, type Face } from "./Shell.tsx";

interface RxData extends Face {
  rx: { date: string; items: { drug: string; dose: string; frequency: string; days: number | null; notes: string }[]; advice: string };
  patient: { name: string; code: string; dob: string; gender: string };
  dentist: { name: string; reg_no: string; specialty: string };
}

export function RxView() {
  const { token = "" } = useParams();
  const q = usePublic<RxData>(`/rx/${token}`);
  if (!q.data) return <PublicState error={q.error} loading={q.isLoading} />;
  const { rx, patient, dentist, brand, business } = q.data;
  const age = patient.dob ? Math.floor((Date.parse(rx.date) - Date.parse(patient.dob)) / (365.25 * 86_400_000)) : null;
  const specialties = entityOf(q.data.product, "provider")?.fields.find((f) => f.key === "specialty")?.options ?? [];
  return (
    <PublicShell face={q.data} title="Prescription">
      <div className="public__actions no-print">
        <Button icon="print" onClick={() => window.print()}>
          Print or save as PDF
        </Button>
      </div>
      <article className="paper rx">
        <header className="paper__head">
          <div className="paper__from">
            {brand.logo ? <img src="/api/brand/logo" alt="" width={52} height={52} className="brand-mark--logo" /> : <Avatar name={brand.short || brand.name} letters={brandLetters(brand)} colour="var(--brand)" size={52} />}
            <div>
              <h2>{brand.name}</h2>
              {business.address && <p className="muted small">{business.address}</p>}
            </div>
          </div>
          <div className="paper__doc">
            <h1 tabIndex={-1}>Prescription</h1>
            <p>
              <strong>{dentist.name}</strong>
            </p>
            {dentist.specialty && <p className="muted small">{optionLabel(specialties, dentist.specialty)}</p>}
            {dentist.reg_no && <p className="muted small">Reg. no. {dentist.reg_no}</p>}
          </div>
        </header>
        <div className="paper__parties">
          <div>
            <p className="paper__label">Patient</p>
            <p>
              <strong>{patient.name}</strong>
              {patient.code ? <span className="muted"> · {patient.code}</span> : null}
            </p>
            <p className="small muted">{[age !== null && `${age} years`, patient.gender && patient.gender[0]!.toUpperCase() + patient.gender.slice(1)].filter(Boolean).join(", ")}</p>
          </div>
          <div>
            <p className="paper__label">Date</p>
            <p>{formatDate(rx.date)}</p>
          </div>
        </div>
        <p className="rx__symbol" aria-hidden="true">
          ℞
        </p>
        <table>
          <thead>
            <tr>
              <th>Medicine</th>
              <th>Dose</th>
              <th>How often</th>
              <th data-align="end">Days</th>
            </tr>
          </thead>
          <tbody>
            {rx.items.map((i, k) => (
              <tr key={k}>
                <td>
                  <strong>{i.drug}</strong>
                  {i.notes && <p className="small muted">{i.notes}</p>}
                </td>
                <td>{i.dose}</td>
                <td>{i.frequency}</td>
                <td data-align="end">{i.days ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rx.advice && (
          <section>
            <p className="paper__label">Advice</p>
            <p style={{ whiteSpace: "pre-wrap" }}>{rx.advice}</p>
          </section>
        )}
        <footer className="paper__foot">
          <span>If anything feels wrong, call {brand.name}{business.phone ? ` on ${phone(business.phone)}` : ""}.</span>
          <span>{dentist.name}</span>
        </footer>
      </article>
    </PublicShell>
  );
}
