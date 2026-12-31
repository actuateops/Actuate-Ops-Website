// /projects: every client's projects as one board, grouped by status:
// the client, service, lead, progress, start to due, and the status,
// changed in place (the row moves to its new group). Opening a row opens
// the project's board.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Button, ButtonLink, ErrorNote } from "../../../components/ui.tsx";
import { useToast } from "../../../components/Toast.tsx";
import { patch } from "../../../lib/api.ts";
import { useApi } from "../../../lib/data.ts";
import { PROJECT_STATUSES } from "../../../../shared/products/studio/entities/projects.ts";
import type { GroupColour } from "../../../../shared/products/studio/vocab.ts";
import { BoardTable, Breadcrumbs, EmptyState, Legend, PeopleCell, ProgressBar, Skeleton, StatusPill, TimelineCell, Toolbar, type BoardColumn } from "../ui/index.ts";
import { ClientMark, groupColourOf, serviceLabel } from "./cells.tsx";
import type { Person, ProjectView, Rights } from "./data.ts";
import "./projects.css";
type Row = ProjectView & { client_colour: GroupColour; next_due: string; items: number };
interface Data {
  projects: Row[];
  people: Person[];
  rights: Rights;
  today: string;
}
const PATH = "/studio/projects";
export function ProjectsPage() {
  const q = useApi<Data>(PATH);
  const qc = useQueryClient();
  const toast = useToast();
  const go = useNavigate();
  const [search, setSearch] = useState("");
  const [lead, setLead] = useState("");
  if (q.isPending) return <Skeleton rows={8} label="Loading the projects" />;
  if (q.error) return <ErrorNote error={q.error} retry={() => void q.refetch()} />;
  const { projects, people, rights, today } = q.data;
  const change = async (row: Row, c: Partial<Row>, what: string) => {
    const key = ["api", PATH];
    qc.setQueryData<Data>(key, (d) => (d ? { ...d, projects: d.projects.map((p) => (p.id === row.id ? { ...p, ...c } : p)) } : d));
    try {
      await patch(`/studio/projects/${row.id}`, c);
      void qc.invalidateQueries({ queryKey: ["api"], predicate: (x) => x.queryKey[1] !== PATH });
    } catch (e) {
      qc.setQueryData<Data>(key, (d) => (d ? { ...d, projects: d.projects.map((p) => (p.id === row.id ? row : p)) } : d));
      toast(`Couldn't ${what}: ${e instanceof Error ? e.message : "something went wrong."} The change was undone.`, "error");
    }
  };
  const words = search.trim().toLowerCase();
  const shown = projects.filter((p) => (!words || `${p.name} ${p.client_name} ${serviceLabel(p.service)}`.toLowerCase().includes(words)) && (!lead || p.lead === lead));
  const columns: BoardColumn<Row>[] = [
    {
      key: "client",
      label: "Client",
      width: 170,
      phone: true,
      render: (p) => (
        <span className="sx-client">
          <ClientMark name={p.client_name} colour={p.client_colour} size={22} />
          <span>{p.client_name}</span>
        </span>
      ),
    },
    { key: "service", label: "Service", width: 108, render: (p) => <span className="sx-chip">{serviceLabel(p.service)}</span> },
    { key: "lead", label: "Lead", width: 120, phone: true, render: (p) => <PeopleCell value={p.lead ? [p.lead] : []} people={people} label="Project lead" onChange={rights.edit ? (v) => void change(p, { lead: v[0] ?? "" }, "change the lead") : undefined} /> },
    { key: "progress", label: "Progress", width: 120, phone: true, render: (p) => <ProgressBar value={p.progress} label={`${p.name} progress`} /> },
    { key: "timeline", label: "Timeline", width: 168, render: (p) => (p.start && p.due ? <TimelineCell start={p.start} end={p.due} today={today} done={p.status === "done"} colour={p.client_colour} /> : <span className="sx-none">{p.billing === "monthly" ? "Monthly, ongoing" : "No dates yet"}</span>) },
    { key: "status", label: "Status", width: 132, fill: true, phone: true, render: (p) => <StatusPill value={p.status} options={PROJECT_STATUSES} label="Project status" onChange={rights.edit ? (v) => void change(p, { status: v }, "change the status") : undefined} /> },
  ];
  const groups = PROJECT_STATUSES.map((s) => ({ id: s.value, title: s.label, colour: groupColourOf(s.colour), rows: shown.filter((p) => p.status === s.value) })).filter((g) => g.rows.length);
  return (
    <div className="sx-page">
      <Breadcrumbs items={[{ label: "Projects" }]} />
      <header className="sx-head">
        <div className="sx-head__titles">
          <h1 className="sx-title">Projects</h1>
          <p className="sx-head__sub">Every client&apos;s projects by status: who leads each, how far along it is and when it&apos;s due. Open one for its board.</p>
        </div>
      </header>
      {projects.length === 0 ? (
        <EmptyState icon="briefcase" title="No projects yet" action={rights.clients ? <ButtonLink to="/clients/new" variant="primary" icon="plus">Add a client</ButtonLink> : undefined}>
          <p>Projects are made when you add a client and pick their services: each service&apos;s playbook fills in the stages, items and dates.</p>
        </EmptyState>
      ) : (
        <>
          <Toolbar search={search} onSearch={setSearch} searchLabel="Search projects and clients" people={people} person={lead} onPerson={setLead} />
          {groups.length ? (
            <BoardTable label="Projects" groups={groups} columns={columns} titleOf={(p) => p.name} titleLabel="Project" titleWidth={240} noun={["project", "projects"]} onOpen={(p) => go(`/projects/${p.id}`)} />
          ) : (
            <EmptyState icon="search" title="No projects match" action={<Button onClick={() => (setSearch(""), setLead(""))}>Clear the filters</Button>}>
              <p>Try another word or lead.</p>
            </EmptyState>
          )}
          <Legend options={PROJECT_STATUSES} title="What the status colours mean" />
        </>
      )}
    </div>
  );
}
