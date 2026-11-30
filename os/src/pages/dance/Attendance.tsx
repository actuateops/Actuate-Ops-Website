// Attendance: every class's roll call over the last week or month, those
// still to take first. An instructor sees their own classes here, and the
// students in their batches (they have no Students page).

import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { addDays, formatTime } from "../../../shared/dates.ts";
import { num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { qs } from "../../lib/api.ts";
import { useApi } from "../../lib/data.ts";
import { Tabs } from "../../components/Tabs.tsx";
import { Icon } from "../../components/Icons.tsx";
import { ButtonLink, Card, Empty, ErrorNote, Loading, Note, PageHead, SearchBox, Segmented, Table, Toolbar, type Column } from "../../components/ui.tsx";
import { ageLabel, Count, dayWord, RollBadge, rollTo, type Session } from "./common.tsx";

type Row = Session & { id: string; done: boolean; marked: number; present: number; absent: number; excused: number; makeups: number };

interface AttData {
  from: string;
  to: string;
  today: string;
  sessions: Omit<Row, "id">[];
  to_take: number;
}

export interface StudentRow {
  id: string;
  name: string;
  age: number | null;
  minor: boolean;
  status: string;
  batches: { id: string; name: string }[];
  styles: string[];
  medical: string;
  contact?: string;
  phone?: string;
  start_date?: string;
}

export function Attendance() {
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const own = !can("students");
  const tab = params.get("tab") === "students" && own ? "students" : "rolls";
  const q = useApi<AttData>("/dance/attendance");
  const head = (
    <PageHead
      title="Attendance"
      sub={own ? "Your classes' roll calls, newest first, and the students in your batches with their medical notes." : "Every class's roll call, newest first. Classes still to mark show first; choose one to take or change its roll call."}
    />
  );
  if (!own) return (
    <>
      {head}
      <Rolls />
    </>
  );
  return (
    <>
      {head}
      <Tabs
        label="Attendance"
        value={tab}
        onChange={(t) => setParams(t === "rolls" ? {} : { tab: t }, { replace: true })}
        tabs={[
          { id: "rolls", label: <>Roll calls <Count n={q.data?.to_take ?? 0} /></>, panel: <Rolls /> },
          { id: "students", label: "Your students", panel: <MyStudents /> },
        ]}
      />
    </>
  );
}

function Rolls() {
  const { today } = useBoot();
  const [range, setRange] = useState<"7" | "30">("7");
  const from = addDays(today, range === "7" ? -6 : -29);
  const q = useApi<AttData>(`/dance/attendance${qs({ from: range === "7" ? undefined : from, to: undefined })}`, { placeholderData: (p) => p });
  const rows: Row[] = (q.data?.sessions ?? []).map((x) => ({ ...x, id: `${x.batch_id}|${x.date}|${x.start}` }));
  const todo = rows.filter((x) => x.done && x.marked < x.enrolled);
  const rest = rows.filter((x) => !(x.done && x.marked < x.enrolled));
  const cols: Column<Row>[] = [
    { key: "class", label: "Class", render: (x) => x.batch },
    { key: "when", label: "When", render: (x) => `${dayWord(x.date, today)}, ${formatTime(x.start)}` },
    { key: "ins", label: "Instructor", render: (x) => (x.instructor_id !== x.batch_instructor_id ? `${x.instructor} (cover)` : x.instructor), wide: true },
    { key: "marked", label: "Marked", align: "end", render: (x) => <span className="num">{`${num(x.marked)} of ${num(x.enrolled)}`}</span> },
    { key: "present", label: "Present", align: "end", render: (x) => <span className="num">{num(x.present)}</span> },
    { key: "absent", label: "Absent", align: "end", render: (x) => <span className="num">{num(x.absent)}</span>, wide: true },
    { key: "excused", label: "Excused", align: "end", render: (x) => <span className="num">{num(x.excused)}</span>, wide: true },
    { key: "state", label: "Roll call", render: (x) => (!x.done && !x.marked ? <span className="muted small">Later today</span> : <RollBadge marked={x.marked} expected={x.enrolled} state={x.done ? "done" : "now"} />) },
  ];
  return (
    <div className="dn-stackgap">
      <Toolbar>
        <Segmented<"7" | "30">
          label="Show"
          value={range}
          onChange={setRange}
          options={[
            { value: "7", label: "Last 7 days" },
            { value: "30", label: "Last 30 days" },
          ]}
        />
      </Toolbar>
      {q.isLoading ? (
        <Loading />
      ) : q.error || !q.data ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : !rows.length ? (
        <Empty icon="checklist" title="No classes in these days">
          <p>Classes appear here from the day they're on, with how far each roll call got.</p>
        </Empty>
      ) : (
        <>
          {todo.length > 0 ? (
            <Card title="Still to take" sub={`${plural(todo.length, "class", "classes")} finished without a full roll call. Take them now so make-up credits and class packs stay right.`} pad={false} className="dn-tablecard">
              <Table rows={todo} columns={cols} to={(x) => rollTo(x.batch_id, x.date)} caption="Roll calls still to take" />
            </Card>
          ) : (
            <Note tone="good" icon="check">Every finished class in these days has its roll call.</Note>
          )}
          <Card title="Roll calls" sub="Today's classes and those already marked." pad={false} className="dn-tablecard">
            <Table rows={rest} columns={cols} to={(x) => rollTo(x.batch_id, x.date)} caption="Roll calls" empty={<p className="muted dn-padline">Nothing else in these days.</p>} />
          </Card>
        </>
      )}
    </div>
  );
}

/** An instructor's students: everyone in their batches, with medical notes. */
function MyStudents() {
  const [q, setQ] = useState("");
  const list = useApi<{ items: StudentRow[] }>(`/dance/students${qs({ q })}`, { placeholderData: (p) => p });
  const items = list.data?.items ?? [];
  return (
    <div className="dn-stackgap">
      <Toolbar>
        <SearchBox value={q} onChange={setQ} placeholder="Find a student by name" label="Find a student" />
      </Toolbar>
      {list.isLoading ? (
        <Loading />
      ) : list.error ? (
        <ErrorNote error={list.error} retry={() => void list.refetch()} />
      ) : !items.length ? (
        <Empty icon={q ? "search" : "users"} title={q ? "Nobody matches" : "No students in your batches yet"}>
          <p>{q ? "Check the spelling, or clear the search." : "Students in the batches you teach show here once they're enrolled."}</p>
        </Empty>
      ) : (
        <Card pad={false} className="dn-tablecard">
          <ul className="dn-people">
            {items.map((s) => (
              <li key={s.id}>
                <Link to={`/students/${s.id}`} className="dn-person">
                  <span className="dn-person__main">
                    <span className="dn-person__name">{s.name}</span>
                    <span className="muted small">{[ageLabel(s.age), s.batches.map((b) => b.name).join(", ")].filter(Boolean).join(" · ")}</span>
                    {s.medical && (
                      <span className="dn-medical dn-medical--small">
                        <Icon name="alert" />
                        <span>{s.medical}</span>
                      </span>
                    )}
                  </span>
                  <Icon name="chevronRight" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="muted small">Everyone in the batches you teach. Open a student for their contact, attendance and practice notes; fees stay with the front desk.</p>
      <ButtonLink to="/timetable" icon="calendar" size="small">
        See your classes this week
      </ButtonLink>
    </div>
  );
}
