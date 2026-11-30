// Everyone learning at the studio: their batches, who to contact (a
// child's parent or guardian) and medical notes, filtered by style, batch
// and status. Open a student to enrol them, record an absence or book a
// make-up.

import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { STUDENT_STATUSES } from "../../../shared/products/dance/entities.ts";
import { num, phone, plural } from "../../../shared/format.ts";
import { useCan } from "../../app/boot.tsx";
import { qs } from "../../lib/api.ts";
import { useApi } from "../../lib/data.ts";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Select } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Button, Empty, ErrorNote, Loading, PageHead, SearchBox, Segmented, Status, Table, Toolbar, type Column } from "../../components/ui.tsx";
import { ageText, useLookups } from "./common.tsx";
import type { StudentRow } from "./Attendance.tsx";

type Show = "" | "active" | "trial" | "paused" | "left";

export function Students() {
  const can = useCan();
  const nav = useNavigate();
  const lookups = useLookups();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const status = (["active", "trial", "paused", "left"].includes(params.get("status") ?? "") ? params.get("status") : "") as Show;
  const style = params.get("style") ?? "";
  const batch = params.get("batch") ?? "";
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };
  const list = useApi<{ items: StudentRow[]; total: number }>(`/dance/students${qs({ q, status, style, batch })}`, { placeholderData: (p) => p });
  const items = list.data?.items ?? [];
  const front = items.some((s) => s.phone !== undefined) || can("students");
  const filtered = !!(q || status || style || batch);

  const cols: Column<StudentRow>[] = [
    { key: "name", label: "Student", render: (s) => s.name },
    { key: "age", label: "Age", render: (s) => ageText(s.age) || <span className="muted">Not known</span> },
    { key: "batches", label: "Batches", render: (s) => (s.batches.length ? s.batches.map((b) => b.name).join(", ") : <span className="muted">Not in a batch</span>) },
    ...(front
      ? [
          {
            key: "contact",
            label: "Contact",
            wide: true,
            render: (s: StudentRow) => (
              <span className="dn-stackcell">
                <span>{s.contact && s.contact !== s.name ? s.contact : "Themselves"}</span>
                {s.phone && <span className="muted small">{phone(s.phone)}</span>}
              </span>
            ),
          },
        ]
      : []),
    { key: "medical", label: "Medical", wide: true, render: (s) => (s.medical ? <span className="dn-medflag" title={s.medical}><Icon name="alert" />Medical note</span> : <span className="muted">None</span>) },
    { key: "status", label: "Status", render: (s) => <Status options={STUDENT_STATUSES} value={s.status} /> },
  ];

  return (
    <>
      <PageHead
        title="Students"
        sub="Everyone learning at the studio, with their batches and who to contact. Open a student to enrol them, record an absence or book a make-up."
        actions={
          can("students", "edit") && (
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
              Add a student
            </Button>
          )
        }
      />
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Name, parent or mobile" label="Find a student" />
        <Segmented<Show>
          label="Status"
          value={status}
          onChange={(v) => set("status", v)}
          options={[
            { value: "", label: "Current" },
            { value: "active", label: "Active" },
            { value: "trial", label: "On trial" },
            { value: "paused", label: "Paused" },
            { value: "left", label: "Left" },
          ]}
        />
        <span className="dn-toolsel">
          <label className="sr-only" htmlFor="dn-st-style">
            Style
          </label>
          <Select id="dn-st-style" value={style} placeholder="Every style" options={(lookups.data?.styles ?? []).map((s) => ({ value: s.id, label: s.label }))} onChange={(v) => set("style", v)} />
        </span>
        <span className="dn-toolsel">
          <label className="sr-only" htmlFor="dn-st-batch">
            Batch
          </label>
          <Select id="dn-st-batch" value={batch} placeholder="Every batch" options={(lookups.data?.batches ?? []).map((b) => ({ value: b.id, label: b.name }))} onChange={(v) => set("batch", v)} />
        </span>
      </Toolbar>
      {list.isLoading ? (
        <Loading />
      ) : list.error ? (
        <ErrorNote error={list.error} retry={() => void list.refetch()} />
      ) : (
        <>
          <p className="muted small dn-count-line" aria-live="polite">
            {filtered ? `${plural(items.length, "student")} match.` : `${plural(items.length, "student")} learning now (active, on trial or paused). Choose Left to see those who've left.`}
          </p>
          <Table
            rows={items}
            columns={cols}
            to={(s) => `/students/${s.id}`}
            caption="Students"
            empty={
              filtered ? (
                <Empty icon="search" title="No students match">
                  <p>Try another name, or choose every style and batch.</p>
                </Empty>
              ) : (
                <Empty icon="users" title="No students yet" action={can("students", "edit") ? <Button icon="plus" onClick={() => setAdding(true)}>Add a student</Button> : undefined}>
                  <p>Add students one by one, import them from Excel in Settings, Data, or join them after a free trial.</p>
                </Empty>
              )
            }
          />
          {items.length > 0 && (
            <p className="muted small">
              {num(items.filter((s) => s.medical).length)} with a medical note. Instructors see these on the roll call.
            </p>
          )}
        </>
      )}
      <RecordDialog
        entity="student"
        open={adding}
        onClose={() => setAdding(false)}
        exclude={["styles", "level", "status", "start_date"]}
        title="Add a student"
        intro="For a child, add their parent or guardian: every message goes to them. Enrol the student in a batch on their page next."
        saveLabel="Add the student"
        onSaved={(r) => nav(`/students/${r.id}`)}
      />
    </>
  );
}
