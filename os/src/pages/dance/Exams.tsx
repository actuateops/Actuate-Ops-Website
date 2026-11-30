// Grade exams for classical styles: who's entered for which board and
// grade, when and where, the exam fee (billed to the family) and the
// result. Instructors enter students and record results; money stays with
// those who see fees.

import { useState } from "react";
import { Link } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { EXAM_RESULTS } from "../../../shared/products/dance/entities.ts";
import { money, num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useList } from "../../lib/data.ts";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, Card, Empty, ErrorNote, Loading, PageHead, Segmented, Stat, StatGrid, Status, Table, type Column } from "../../components/ui.tsx";
import { shortDate, type Exam } from "./common.tsx";

type Show = "coming" | "results" | "all";

export function Exams() {
  const { today } = useBoot();
  const can = useCan();
  const toast = useToast();
  const [show, setShow] = useState<Show>("coming");
  const [open, setOpen] = useState<{ id: string | null; result?: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const list = useList<Exam>("exam", { sort: "day", limit: 500 });
  const bill = useAction((id: string) => post<{ data: { number: string }; amount: number | null }>(`/dance/bill/exam/${id}`));
  const edit = can("exams", "edit");
  // Entering someone needs the student list; instructors (no students module) record results only.
  const enter = edit && can("students");
  const fees = can("fees") || can("billing");
  const canBill = edit && can("billing", "edit");
  const all = list.data?.items ?? [];
  const coming = all.filter((e) => e.data.status === "entered" || (e.data.exam_date && e.data.exam_date >= today));
  const results = all.filter((e) => e.data.status !== "entered" && (!e.data.exam_date || e.data.exam_date < today)).reverse();
  const rows = show === "coming" ? coming : show === "results" ? results : [...all].reverse();
  const unbilled = coming.filter((e) => e.data.fee && !e.data.invoice_id);
  const passed = results.filter((e) => ["passed", "first_class", "distinction"].includes(e.data.status)).length;

  const cols: Column<Rec<Exam>>[] = [
    { key: "who", label: "Student", render: (e) => <Link to={`/students/${e.data.student_id}`} className="table__link">{e.data.student_name}</Link> },
    {
      key: "what",
      label: "Exam",
      render: (e) => (
        <span className="dn-stackcell">
          <span>{[e.data.style, e.data.grade].filter(Boolean).join(" ") || "Not set"}</span>
          {e.data.board && <span className="muted small">{e.data.board}</span>}
        </span>
      ),
    },
    {
      key: "when",
      label: "When and where",
      render: (e) => (
        <span className="dn-stackcell">
          <span className="nowrap">{e.data.exam_date ? shortDate(e.data.exam_date, today, true) : "Date not set"}</span>
          {e.data.centre && <span className="muted small">{e.data.centre}</span>}
        </span>
      ),
    },
    ...(fees
      ? [
          {
            key: "fee",
            label: "Fee",
            align: "end" as const,
            render: (e: Rec<Exam>) =>
              !e.data.fee ? (
                <span className="muted">None</span>
              ) : e.data.invoice_id ? (
                <Link to={`/billing/${e.data.invoice_id}`} className="dn-billed" onClick={(ev) => ev.stopPropagation()}>
                  <Icon name="receipt" />
                  {money(e.data.fee)} billed
                </Link>
              ) : (
                <span className="num">{money(e.data.fee)}</span>
              ),
          },
        ]
      : []),
    { key: "result", label: "Result", render: (e) => <span className="dn-rowacts"><Status options={EXAM_RESULTS} value={e.data.status} />{e.data.marks && <span className="muted small">{e.data.marks}</span>}</span> },
    ...(edit
      ? [
          {
            key: "act",
            label: "",
            align: "end" as const,
            render: (e: Rec<Exam>) => (
              <span className="dn-rowacts" onClick={(ev) => ev.stopPropagation()}>
                {canBill && fees && e.data.fee && !e.data.invoice_id && (
                  <Button
                    size="small"
                    busy={busy === e.id}
                    onClick={async () => {
                      setBusy(e.id);
                      try {
                        const r = await bill.mutateAsync(e.id);
                        toast(`Exam fee billed: ${r.data.number}, ${money(r.amount)}`);
                      } catch (err) {
                        toast(err instanceof Error ? err.message : "Couldn't bill it.", "error");
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    Bill the fee
                  </Button>
                )}
                {(!e.data.exam_date || e.data.exam_date <= today) && (
                  <Button size="small" variant="quiet" onClick={() => setOpen({ id: e.id, result: true })}>
                    Record the result
                  </Button>
                )}
              </span>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHead
        title="Exams"
        sub={`Grade exam entries for classical styles: who's entered, when and where, ${fees ? "the fee and " : ""}the result.`}
        actions={
          enter && (
            <Button variant="primary" icon="plus" onClick={() => setOpen({ id: null })}>
              Enter a student
            </Button>
          )
        }
      />
      {list.isLoading ? (
        <Loading />
      ) : list.error ? (
        <ErrorNote error={list.error} retry={() => void list.refetch()} />
      ) : (
        <>
          <StatGrid count={fees ? 4 : 2}>
            {[
              <Stat key="coming" label="Entered" value={num(coming.length)} detail={coming.length ? `Next: ${shortDate(coming.filter((e) => e.data.exam_date).map((e) => e.data.exam_date).sort()[0] ?? today, today, true)}` : "Nobody entered yet"} />,
              <Stat key="passed" label="Passed" value={num(passed)} tone={passed ? "good" : undefined} detail={results.length ? `Of ${plural(results.length, "result")} recorded` : "No results yet"} />,
              ...(fees
                ? [
                    <Stat key="fees" label="Exam fees to bill" value={num(unbilled.length)} tone={unbilled.length ? "warn" : undefined} detail={unbilled.length ? money(unbilled.reduce((t, e) => t + (e.data.fee ?? 0), 0)) : "Every fee is billed"} />,
                    <Stat key="billed" label="Exam fees billed" value={money(coming.filter((e) => e.data.invoice_id).reduce((t, e) => t + (e.data.fee ?? 0), 0))} detail={`${plural(coming.filter((e) => e.data.invoice_id).length, "entry", "entries")} for exams to come`} />,
                  ]
                : []),
            ]}
          </StatGrid>
          <Card
            pad={false}
            className="dn-tablecard"
            title={show === "coming" ? "Entered" : show === "results" ? "Results" : "Every entry"}
            actions={
              <Segmented<Show>
                label="Show"
                value={show}
                onChange={setShow}
                options={[
                  { value: "coming", label: "Entered", count: coming.length },
                  { value: "results", label: "Results", count: results.length },
                  { value: "all", label: "All", count: all.length },
                ]}
              />
            }
          >
            <Table
              rows={rows}
              columns={cols}
              onOpen={enter ? (e) => setOpen({ id: e.id }) : undefined}
              caption="Exam entries"
              empty={
                <Empty icon="file" title={show === "results" ? "No results yet" : "Nobody entered yet"}>
                  <p>{show === "results" ? "Record each result after the exam: passed, first class, distinction or didn't pass." : enter ? "Enter students for their board's grade exam with its date, centre and fee." : "The front desk enters students for their grade exams. Record each result here after the exam."}</p>
                </Empty>
              }
            />
          </Card>
        </>
      )}
      <RecordDialog
        entity="exam"
        id={open?.id ?? null}
        open={!!open}
        onClose={() => setOpen(null)}
        only={open?.result ? ["status", "marks"] : undefined}
        exclude={open?.result ? undefined : fees ? [] : ["fee"]}
        title={open?.result ? "Record the result" : open?.id ? "Change the exam entry" : "Enter a student for an exam"}
        saveLabel={open?.id ? undefined : "Enter them"}
        canDelete={!open?.result}
      />
    </>
  );
}
