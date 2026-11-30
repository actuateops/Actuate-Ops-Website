// The maternity home's bed board: every bed by kind (labour room, ward,
// private rooms), who's in it, since when and why, with a free bed one
// click from an admission, and the latest discharges below.

import { useState } from "react";
import { Link } from "react-router";
import { addDays, formatTime } from "../../../shared/dates.ts";
import { num, plural } from "../../../shared/format.ts";
import { useApi } from "../../lib/data.ts";
import { useBoot, useIsAdmin } from "../../app/boot.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, Loading, PageHead, Stat, StatGrid, Table } from "../../components/ui.tsx";
import { OgIcon } from "./icons.tsx";
import { AdmitDialog } from "./MaternityDialogs.tsx";
import { Code, shortDate, useAccess, type AdmissionRow, type Bed, type BedBoard } from "./kit.tsx";
import "../clinic/clinic.css";
import "./obgyn.css";

const GROUPS: [Bed["kind"], string][] = [
  ["labour", "Labour room"],
  ["ward", "Ward"],
  ["private", "Private rooms"],
];

export function Maternity() {
  const boot = useBoot();
  const a = useAccess();
  const admin = useIsAdmin();
  const board = useApi<BedBoard>("/obgyn/beds", { refetchInterval: 60_000 });
  const out = useApi<{ items: AdmissionRow[] }>("/obgyn/admissions?status=discharged");
  const [admit, setAdmit] = useState<{ bed?: string } | null>(null);

  const head = (
    <PageHead
      title="Maternity home"
      sub="Every bed, who's in it, since when and why. Admit, move beds, take deposits and discharge with the summary."
      actions={
        a.maternityEdit && (
          <Button variant="primary" icon="plus" onClick={() => setAdmit({})}>
            Admit a patient
          </Button>
        )
      }
    />
  );

  if (board.isLoading)
    return (
      <>
        {head}
        <Loading />
      </>
    );
  if (board.error || !board.data)
    return (
      <>
        {head}
        <ErrorNote error={board.error} retry={() => void board.refetch()} />
      </>
    );

  const b = board.data;
  const recent = (out.data?.items ?? []).filter((x) => x.data.discharged_at).sort((x, y) => y.data.discharged_at.localeCompare(x.data.discharged_at));
  const lastWeek = recent.filter((x) => x.data.discharged_at.slice(0, 10) >= addDays(boot.today, -6)).length;

  if (!b.beds.length)
    return (
      <>
        {head}
        <Card>
          <Empty icon="layers" title="No beds set up yet" action={admin ? <ButtonLink to="/settings/clinic">Add beds in Settings</ButtonLink> : undefined}>
            <p>{admin ? "Add the labour room, ward beds and private rooms in Settings, Clinic. The board then shows who's in each one." : "The owner adds the maternity home's beds in Settings. The board then shows who's in each one."}</p>
          </Empty>
        </Card>
        {admit && <AdmitDialog open onClose={() => setAdmit(null)} bed={admit.bed} />}
      </>
    );

  return (
    <>
      {head}
      <StatGrid count={4}>
        <Stat label="Beds" value={num(b.counts.total)} detail={GROUPS.map(([k, l]) => `${b.beds.filter((x) => x.kind === k && x.active).length} ${k === "labour" ? "labour" : k === "ward" ? "ward" : "private"}`).join(", ")} />
        <Stat label="Taken" value={num(b.counts.occupied)} detail={b.counts.occupied ? `${plural(b.counts.occupied, "patient")} in now` : "Nobody in"} tone={b.counts.occupied && !b.counts.free ? "warn" : undefined} />
        <Stat label="Free" value={num(b.counts.free)} detail={b.counts.free ? "Ready for an admission" : "Every bed is taken"} tone={b.counts.free ? undefined : "bad"} />
        <Stat label="Discharged this week" value={out.data ? num(lastWeek) : "–"} detail="In the last seven days" />
      </StatGrid>

      <div className="og-board">
        {GROUPS.map(([kind, label]) => {
          const beds = b.beds.filter((x) => x.kind === kind);
          if (!beds.length) return null;
          return (
            <section key={kind} className="og-board__group" aria-label={label}>
              <h2 className="og-board__title">
                {label} <span className="og-dim">· {beds.filter((x) => x.free).length} of {beds.filter((x) => x.active).length} free</span>
              </h2>
              <ul className="og-beds">
                {beds.map((bed) => (
                  <BedCard key={bed.id} bed={bed} today={boot.today} canAdmit={a.maternityEdit} onAdmit={() => setAdmit({ bed: bed.id })} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <Card title="Recently discharged" sub={recent.length ? `The last ${Math.min(10, recent.length)}, newest first.` : undefined} pad={false}>
        <Table
          rows={recent.slice(0, 10)}
          caption="Recently discharged"
          to={(r) => `/maternity/${r.id}`}
          empty={<p className="muted dn-pad">Nobody has been discharged yet. Discharges show here with their summary.</p>}
          columns={[
            { key: "who", label: "Patient", render: (r) => r.data.patient_name },
            { key: "bed", label: "Bed", render: (r) => r.bed_label },
            { key: "reason", label: "Reason", render: (r) => r.reason_label },
            { key: "in", label: "Admitted", wide: true, render: (r) => shortDate(r.data.admitted_at.slice(0, 10), boot.today) },
            { key: "out", label: "Discharged", render: (r) => `${shortDate(r.data.discharged_at.slice(0, 10), boot.today)}, ${formatTime(r.data.discharged_at)}` },
            { key: "ip", label: "IP no.", wide: true, render: (r) => <span className="og-code__v">{r.data.ip_no}</span> },
          ]}
        />
      </Card>

      {admit && <AdmitDialog open onClose={() => setAdmit(null)} bed={admit.bed} />}
    </>
  );
}

function BedCard({ bed, today, canAdmit, onAdmit }: { bed: Bed; today: string; canAdmit: boolean; onAdmit: () => void }) {
  const x = bed.admission;
  const p = x?.pregnancy;
  return (
    <li className="og-bed" data-free={(!x && bed.active) || undefined} data-off={!bed.active || undefined}>
      <div className="og-bed__head">
        <span className="og-bed__name">
          <OgIcon name="bed" />
          {bed.name}
        </span>
        {x ? <Badge tone="brand">{`Day ${x.days + 1}`}</Badge> : bed.active ? <Badge tone="good">Free</Badge> : <Badge>Not in use</Badge>}
      </div>
      {x ? (
        <div className="og-bed__who">
          <Link to={`/maternity/${x.id}`} className="og-bed__patient">
            {x.patient_name}
          </Link>
          <span className="og-bed__sub">
            {x.reason_label} · since {x.since_label}
          </span>
          {p && <span className="og-bed__sub">{p.status === "ongoing" ? `${p.week_label} weeks pregnant` : p.status === "delivered" ? `Gave birth ${shortDate(p.delivered_on, today)}${p.delivery ? `, ${p.delivery === "caesarean" ? "caesarean" : p.delivery === "assisted" ? "assisted" : "normal"} delivery` : ""}` : ""}</span>}
          {x.doctor && <span className="og-bed__sub">{x.doctor}</span>}
        </div>
      ) : (
        <p className="og-bed__empty">{bed.active ? `${bed.kind_label}, ready for an admission.` : "Taken out of use in Settings."}</p>
      )}
      <div className="og-bed__foot">
        {x ? (
          <>
            <Code value={x.ip_no} label="IP number" />
            <Link to={`/maternity/${x.id}`} className="og-steplink">
              Open the admission
            </Link>
          </>
        ) : bed.active && canAdmit ? (
          <Button size="small" icon="plus" onClick={onAdmit} aria-label={`Admit a patient to ${bed.name}`}>
            Admit here
          </Button>
        ) : null}
      </div>
    </li>
  );
}
