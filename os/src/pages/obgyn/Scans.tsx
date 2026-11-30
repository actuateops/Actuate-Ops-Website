// Scans, month by month: each one's report and, for a scan in pregnancy,
// its Form F and whether the form is complete. Adding a scan makes its
// Form F at once. A link to one scan (?scan=) opens it, in its own month.

import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatMonth } from "../../../shared/dates.ts";
import { num, plural } from "../../../shared/format.ts";
import { SCAN_TYPES } from "../../../shared/products/obgyn/entities.ts";
import { useApi } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { Button, Card, Empty, ErrorNote, Loading, PageHead, Stat, StatGrid, Toolbar } from "../../components/ui.tsx";
import { AddScanDialog, ScanReportDialog } from "./ScanDialogs.tsx";
import { ScanTable } from "./Pregnancy.tsx";
import { MonthPicker, ScansNav, useAccess, type Scan, type ScanRow } from "./kit.tsx";
import "../clinic/clinic.css";
import "./obgyn.css";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function Scans() {
  const boot = useBoot();
  const a = useAccess();
  const [params, setParams] = useSearchParams();
  const thisMonth = boot.today.slice(0, 7);
  const month = MONTH.test(params.get("month") ?? "") ? params.get("month")! : thisMonth;
  const type = params.get("type") ?? "";
  const scanId = params.get("scan");
  const [adding, setAdding] = useState(false);
  const q = useApi<{ items: ScanRow[] }>(`/obgyn/scans?month=${month}${type ? `&type=${type}` : ""}`);
  const found = scanId ? q.data?.items.find((s) => s.id === scanId) : undefined;
  // A link to a scan from another month: find its month, then open it there.
  const lookup = useApi<Rec<Scan>>(scanId && q.data && !found ? `/r/scan/${scanId}` : null);
  useEffect(() => {
    const m = lookup.data?.data.date.slice(0, 7);
    if (m && m !== month) setParams({ month: m, scan: scanId! }, { replace: true });
  }, [lookup.data, month, scanId, setParams]);

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    next.delete("scan");
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const head = (
    <PageHead
      title="Scans and Form F"
      sub="Every scan, its report and, for a scan in pregnancy, its Form F in the PCPNDT register."
      actions={
        a.scansEdit && (
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Add a scan
          </Button>
        )
      }
    />
  );

  const rows = q.data?.items ?? [];
  const toWrite = rows.filter((s) => s.data.status !== "reported").length;
  const forms = rows.filter((s) => s.form_f);
  const incomplete = forms.filter((s) => s.form_f?.status !== "complete").length;

  return (
    <>
      {head}
      <ScansNav />
      <Toolbar>
        <MonthPicker value={month} max={thisMonth} onChange={(m) => set("month", m === thisMonth ? "" : m)} />
        <select aria-label="Kind of scan" className="og-select" value={type} onChange={(e) => set("type", e.target.value)}>
          <option value="">Every kind of scan</option>
          {SCAN_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </Toolbar>
      {q.isLoading ? (
        <Loading />
      ) : q.error || !q.data ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <>
          <StatGrid count={4}>
            <Stat label={`Scans in ${formatMonth(month)}`} value={num(rows.length)} detail={type ? SCAN_TYPES.find((t) => t.value === type)?.label : "Every kind"} />
            <Stat label="Reports to write" value={num(toWrite)} detail={toWrite ? "Open a scan to write its report" : "Every report is written"} tone={toWrite ? "warn" : undefined} />
            <Stat label="Scans in pregnancy" value={num(forms.length)} detail="Each one has a Form F" />
            <Stat label="Form F incomplete" value={num(incomplete)} detail={incomplete ? (incomplete === 1 ? "Finish it in the register" : "Finish them in the register") : forms.length ? "Every form is complete" : "No forms this month"} tone={incomplete ? "warn" : undefined} to={`/scans/register?month=${month}`} />
          </StatGrid>
          <Card pad={false}>
            <ScanTable
              rows={rows}
              today={boot.today}
              canEdit={a.scansEdit}
              showPatient
              onOpen={(s) => set("scan", s.id)}
              empty={
                <Empty icon="eye" title={`No scans in ${formatMonth(month)}${type ? " of this kind" : ""}`} action={a.scansEdit && month === thisMonth ? <Button icon="plus" onClick={() => setAdding(true)}>Add a scan</Button> : undefined}>
                  <p>{month === thisMonth ? "Scans show here as they're added, from the patient's page, her pregnancy or Add a scan." : "Choose another month, or every kind of scan."}</p>
                </Empty>
              }
            />
          </Card>
          {rows.length > 0 && <p className="muted small">{plural(rows.length, "scan")}, newest first. Open one to read or write its report.</p>}
        </>
      )}
      {a.scansEdit && <AddScanDialog open={adding} onClose={() => setAdding(false)} />}
      <ScanReportDialog scan={found ?? null} onClose={() => set("scan", "")} canEdit={a.scansEdit} />
    </>
  );
}
