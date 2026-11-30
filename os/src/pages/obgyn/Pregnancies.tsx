// Every ongoing pregnancy with her week, due date, what's next in the
// clinic's schedule and (for clinical roles) her risk flags, filtered by
// trimester, high risk, doctor and due soon. The filters live in the
// address (?trimester=2&risk=1), so Today and Reports can link to a view.

import { useState } from "react";
import { useSearchParams } from "react-router";
import { formatDate } from "../../../shared/dates.ts";
import { num, plural } from "../../../shared/format.ts";
import { useApi, useList } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { Button, Empty, ErrorNote, Loading, PageHead, SearchBox, Segmented, Table, Toolbar, type Column } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { PregnancyDialog } from "./PregnancyDialogs.tsx";
import { RiskBadges, StepStatusBadge, WeekBadge, isTreatingDoctor, useAccess, type Provider, type Summary } from "./kit.tsx";
import "../clinic/clinic.css";
import "./obgyn.css";

type Show = "ongoing" | "delivered" | "ended";

export function Pregnancies() {
  const boot = useBoot();
  const a = useAccess();
  const [params, setParams] = useSearchParams();
  const show: Show = params.get("status") === "delivered" ? "delivered" : params.get("status") === "ended" ? "ended" : "ongoing";
  const trimester = ["1", "2", "3"].includes(params.get("trimester") ?? "") ? params.get("trimester")! : "";
  const risk = params.get("risk") === "1" && a.clinical;
  const soon = params.get("due") === "14";
  const doctor = params.get("doctor") ?? "";
  const [q, setQ] = useState("");
  const [registering, setRegistering] = useState(false);
  const list = useApi<{ items: Summary[]; total: number }>(`/obgyn/pregnancies?status=${show}`);
  const providers = useList<Provider>("provider", { limit: 100 });
  const doctors = (providers.data?.items ?? []).filter(isTreatingDoctor);

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const head = (
    <PageHead
      title="Pregnancies"
      sub="Every pregnancy at the clinic with her week, due date and what's next in the clinic's schedule."
      actions={
        a.pregnancyEdit && (
          <Button variant="primary" icon="plus" onClick={() => setRegistering(true)}>
            Register a pregnancy
          </Button>
        )
      }
    />
  );

  const dialog = <PregnancyDialog open={registering} onClose={() => setRegistering(false)} />;

  if (list.isLoading)
    return (
      <>
        {head}
        <Loading />
        {dialog}
      </>
    );
  if (list.error || !list.data)
    return (
      <>
        {head}
        <ErrorNote error={list.error} retry={() => void list.refetch()} />
        {dialog}
      </>
    );

  const all = list.data.items;
  const needle = q.trim().toLowerCase();
  // Every filter but the trimester, so the trimester counts say what choosing one would show.
  const base = all.filter((p) => (!needle || p.patient_name.toLowerCase().includes(needle) || p.anc_no.toLowerCase().includes(needle)) && (!risk || p.high_risk) && (!soon || p.days_to_go <= 14) && (!doctor || p.doctor_id === doctor));
  const rows = trimester ? base.filter((p) => String(p.trimester) === trimester) : base;
  const filtered = !!(needle || risk || soon || doctor || trimester);
  const clear = () => {
    setQ("");
    setParams(show === "ongoing" ? {} : { status: show }, { replace: true });
  };

  const columns: Column<Summary>[] =
    show === "ongoing"
      ? [
          {
            key: "name",
            label: "Patient",
            render: (p) => (
              <span className="dn-cellstack">
                <span className="dn-nowrap">{p.patient_name}</span>
                <span className="dn-cellsub">{p.anc_no}</span>
              </span>
            ),
          },
          {
            key: "week",
            label: "Week",
            render: (p) => (
              <span className="dn-cellstack">
                <WeekBadge label={p.week_label} title={p.weeks_text} />
                <span className="dn-cellsub">{p.trimester_label} trimester</span>
              </span>
            ),
          },
          {
            key: "due",
            label: "Due date",
            render: (p) => (
              <span className="dn-cellstack">
                <span className="dn-nowrap">{p.edd_label}</span>
                <span className="dn-cellsub">{p.days_to_go < 0 ? `${plural(-p.days_to_go, "day")} past` : p.days_to_go === 0 ? "Today" : `In ${plural(p.days_to_go, "day")}`}</span>
              </span>
            ),
          },
          {
            key: "next",
            label: "Next in the schedule",
            render: (p) =>
              p.next ? (
                <span className="dn-cellstack">
                  <span className="og-ff">
                    {p.next.name}
                    <StepStatusBadge status={p.next.status} label={p.next.status_label} />
                  </span>
                  {/* Its weeks, unless they only repeat the badge ("Due now"). */}
                  {p.next.window_label && p.next.window_label.toLowerCase() !== p.next.status_label.toLowerCase() && <span className="dn-cellsub">{p.next.window_label}</span>}
                </span>
              ) : (
                <span className="muted">Nothing left in the schedule</span>
              ),
          },
          ...(a.clinical ? [{ key: "risk", label: "Risk flags", render: (p: Summary) => (p.risk_labels.length ? <RiskBadges risks={p.risks} labels={p.risk_labels} /> : <span className="muted">None</span>) }] : []),
          { key: "doctor", label: "Doctor", wide: true, render: (p) => (p.doctor ? <span className="dn-nowrap">{p.doctor}</span> : <span className="muted">Not chosen</span>) },
        ]
      : [
          {
            key: "name",
            label: "Patient",
            render: (p) => (
              <span className="dn-cellstack">
                <span>{p.patient_name}</span>
                <span className="dn-cellsub">{p.anc_no}</span>
              </span>
            ),
          },
          {
            key: "outcome",
            label: show === "delivered" ? "Born" : "Ended",
            render: (p) => (
              <span className="dn-cellstack">
                <span className="dn-nowrap">{p.outcome_on ? formatDate(p.outcome_on, { weekday: true, noYear: p.outcome_on.slice(0, 4) === boot.today.slice(0, 4) }) : ""}</span>
                {show === "delivered" && p.delivery && <span className="dn-cellsub">{p.delivery === "caesarean" ? "Caesarean" : p.delivery === "assisted" ? "Assisted" : "Normal"} delivery</span>}
              </span>
            ),
          },
          {
            key: "next",
            label: "Next in the schedule",
            render: (p) =>
              p.next ? (
                <span className="og-ff">
                  {p.next.name}
                  <StepStatusBadge status={p.next.status} label={p.next.status_label} />
                </span>
              ) : (
                <span className="muted">Nothing left</span>
              ),
          },
          { key: "doctor", label: "Doctor", wide: true, render: (p) => p.doctor || <span className="muted">Not chosen</span> },
        ];

  return (
    <>
      {head}
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Search by name or ANC no." label="Search pregnancies" />
        <select aria-label="Which pregnancies" value={show} onChange={(e) => setParams(e.target.value === "ongoing" ? {} : { status: e.target.value }, { replace: true })} className="og-select">
          <option value="ongoing">Ongoing</option>
          <option value="delivered">Delivered</option>
          <option value="ended">Ended early</option>
        </select>
        {doctors.length > 1 && (
          <select aria-label="Doctor" value={doctor} onChange={(e) => setParam("doctor", e.target.value)} className="og-select">
            <option value="">Every doctor</option>
            {doctors.map((p) => (
              <option key={p.id} value={p.id}>
                {p.data.name}
              </option>
            ))}
          </select>
        )}
      </Toolbar>
      {show === "ongoing" && (
        <div className="og-filters">
          <Segmented
            label="Trimester"
            value={trimester}
            onChange={(v) => setParam("trimester", v)}
            options={[
              { value: "", label: "All", count: base.length },
              { value: "1", label: "First trimester", count: base.filter((p) => p.trimester === 1).length },
              { value: "2", label: "Second", count: base.filter((p) => p.trimester === 2).length },
              { value: "3", label: "Third", count: base.filter((p) => p.trimester === 3).length },
            ]}
          />
          <div className="chips" role="group" aria-label="Only show">
            {a.clinical && (
              <button type="button" className="chip" aria-pressed={risk} onClick={() => setParam("risk", risk ? "" : "1")}>
                {risk && <Icon name="check" />}
                High risk
                <span className="og-chipcount">{num(all.filter((p) => p.high_risk).length)}</span>
              </button>
            )}
            <button type="button" className="chip" aria-pressed={soon} onClick={() => setParam("due", soon ? "" : "14")}>
              {soon && <Icon name="check" />}
              Due in the next two weeks
              <span className="og-chipcount">{num(all.filter((p) => p.days_to_go <= 14).length)}</span>
            </button>
          </div>
        </div>
      )}
      <div className="og-list">
        <Table
          rows={rows}
          columns={columns}
          caption="Pregnancies"
          to={(p) => `/pregnancies/${p.id}`}
          empty={
            filtered ? (
              <Empty icon="search" title="No pregnancies match" action={<Button onClick={clear}>Clear the filters</Button>}>
                <p>{all.length ? `Clear the filters to see all ${plural(all.length, show === "ongoing" ? "ongoing pregnancy" : "pregnancy", show === "ongoing" ? "ongoing pregnancies" : "pregnancies")}.` : "Try another search."}</p>
              </Empty>
            ) : show === "ongoing" ? (
              <Empty icon="users" title="No ongoing pregnancies yet" action={a.pregnancyEdit ? <Button icon="plus" onClick={() => setRegistering(true)}>Register a pregnancy</Button> : undefined}>
                <p>Register a pregnancy from a patient's page, or here. Her week, due date and the clinic's schedule follow from her last period.</p>
              </Empty>
            ) : (
              <Empty icon="calendar" title={show === "delivered" ? "No births recorded yet" : "No pregnancies ended early"}>
                <p>{show === "delivered" ? "Record a birth from the pregnancy's page with Record the outcome." : "When a pregnancy ends early, record it from its page."}</p>
              </Empty>
            )
          }
        />
      </div>
      {rows.length > 0 && (
        <p className="muted small">
          {plural(rows.length, show === "ongoing" ? "ongoing pregnancy" : "pregnancy", show === "ongoing" ? "ongoing pregnancies" : "pregnancies")}
          {filtered ? ` of ${num(all.length)}` : ""}
          {show === "ongoing" ? ", soonest due first." : ", latest first."}
          {filtered && (
            <>
              {" "}
              <button type="button" className="dn-linkbtn" onClick={clear}>
                Clear the filters
              </button>
            </>
          )}
        </p>
      )}
      {dialog}
    </>
  );
}
