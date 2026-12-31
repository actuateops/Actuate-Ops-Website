// /clients: every client as a board grouped by status (Lead, Onboarding,
// Active, Paused, Left): the account manager, the services they buy (from
// their projects), progress across their work, the next due date, who the
// work waits on, and how many contacts use the portal. Status and manager
// change in place; search and the manager filter narrow the board.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Button, ButtonLink, ErrorNote } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { useToast } from "../../../components/Toast.tsx";
import { patch } from "../../../lib/api.ts";
import { useApi } from "../../../lib/data.ts";
import { CLIENT_STATUSES } from "../../../../shared/products/studio/entities/clients.ts";
import type { GroupColour } from "../../../../shared/products/studio/vocab.ts";
import { BoardTable, Breadcrumbs, DateCell, EmptyState, Legend, PeopleCell, ProgressBar, Skeleton, StatusPill, Toolbar, type BoardColumn } from "../ui/index.ts";
import { ClientMark, groupColourOf, ServiceChips, serviceLabel } from "../projects/cells.tsx";
import type { Person, Rights } from "../projects/data.ts";
import "../projects/projects.css";
interface Row {
  id: string;
  name: string;
  status: string;
  colour: GroupColour;
  city: string;
  industry: string;
  manager: string;
  services: string[];
  projects: number;
  progress: number;
  items: number;
  next_due: string;
  waiting: { us: number; client: number };
  contacts: number;
  portal: number;
}
interface Data {
  clients: Row[];
  people: Person[];
  rights: Rights;
  projects: boolean;
  today: string;
}
const PATH = "/studio/clients";
/** Who the open work waits on: us (working, stuck, in review) or the client (waiting on client). */
function WaitingOn({ w }: { w: Row["waiting"] }) {
  if (!w.us && !w.client) return <span className="sx-none">Nobody right now</span>;
  return (
    <span className="sx-waiting">
      {w.us > 0 && (
        <span className="sx-wait" data-who="us">
          Us <b>{w.us}</b>
        </span>
      )}
      {w.client > 0 && (
        <span className="sx-wait" data-who="client">
          Client <b>{w.client}</b>
        </span>
      )}
      <span className="sr-only">
        {w.us} {w.us === 1 ? "item waits" : "items wait"} on us and {w.client} on the client
      </span>
    </span>
  );
}
export function ClientsPage() {
  const q = useApi<Data>(PATH);
  const qc = useQueryClient();
  const toast = useToast();
  const go = useNavigate();
  const [search, setSearch] = useState("");
  const [manager, setManager] = useState("");
  if (q.isPending) return <Skeleton rows={8} label="Loading the clients" />;
  if (q.error) return <ErrorNote error={q.error} retry={() => void q.refetch()} />;
  const { clients, people, rights, today } = q.data;
  const change = async (row: Row, c: Partial<Row>, what: string) => {
    const key = ["api", PATH];
    qc.setQueryData<Data>(key, (d) => (d ? { ...d, clients: d.clients.map((x) => (x.id === row.id ? { ...x, ...c } : x)) } : d));
    try {
      await patch(`/studio/clients/${row.id}`, c);
      void qc.invalidateQueries({ queryKey: ["api"], predicate: (x) => x.queryKey[1] !== PATH });
    } catch (e) {
      qc.setQueryData<Data>(key, (d) => (d ? { ...d, clients: d.clients.map((x) => (x.id === row.id ? row : x)) } : d));
      toast(`Couldn't ${what}: ${e instanceof Error ? e.message : "something went wrong."} The change was undone.`, "error");
    }
  };
  const words = search.trim().toLowerCase();
  const shown = clients.filter((c) => (!words || `${c.name} ${c.city} ${c.industry} ${c.services.map(serviceLabel).join(" ")}`.toLowerCase().includes(words)) && (!manager || c.manager === manager));
  const columns: BoardColumn<Row>[] = [
    { key: "status", label: "Status", width: 116, fill: true, phone: true, render: (c) => <StatusPill value={c.status} options={CLIENT_STATUSES} label="Client status" onChange={rights.clients ? (v) => void change(c, { status: v }, "change the status") : undefined} /> },
    { key: "manager", label: "Account manager", width: 124, phone: true, render: (c) => <PeopleCell value={c.manager ? [c.manager] : []} people={people} label="Account manager" onChange={rights.clients ? (v) => void change(c, { manager: v[0] ?? "" }, "change the account manager") : undefined} /> },
    ...(q.data.projects
      ? ([
          { key: "services", label: "Services", width: 170, render: (c) => <ServiceChips services={c.services} /> },
          { key: "progress", label: "Progress", width: 108, render: (c) => (c.items ? <ProgressBar value={c.progress} label={`${c.name}: share of their items done`} /> : <span className="sx-none">No items yet</span>) },
          { key: "due", label: "Next due", width: 120, phone: true, render: (c) => (c.next_due ? <DateCell value={c.next_due} today={today} /> : <span className="sx-none">Nothing open</span>) },
          { key: "waiting", label: "Waiting on", width: 136, phone: true, render: (c) => <WaitingOn w={c.waiting} /> },
        ] satisfies BoardColumn<Row>[])
      : []),
    {
      key: "portal",
      label: "Portal",
      width: 84,
      render: (c) => (
        <span className="sx-portal" title={`${c.portal} of ${c.contacts} contacts can use the portal`}>
          <Icon name="users" />
          {c.portal} of {c.contacts}
          <span className="sr-only"> contacts can use the portal</span>
        </span>
      ),
    },
  ];
  const groups = CLIENT_STATUSES.map((s) => ({ id: s.value, title: s.label, colour: groupColourOf(s.colour), rows: shown.filter((c) => c.status === s.value) })).filter((g) => g.rows.length);
  return (
    <div className="sx-page">
      <Breadcrumbs items={[{ label: "Clients" }]} />
      <header className="sx-head">
        <div className="sx-head__titles">
          <h1 className="sx-title">Clients</h1>
          <p className="sx-head__sub">Every client by status: who looks after them, what they buy from you, how far along the work is and who it&apos;s waiting on.</p>
        </div>
        {rights.clients && (
          <div className="sx-head__actions">
            <ButtonLink to="/clients/new" variant="primary" icon="plus">
              Add a client
            </ButtonLink>
          </div>
        )}
      </header>
      {clients.length === 0 ? (
        <EmptyState icon="users" title="No clients yet" action={rights.clients ? <ButtonLink to="/clients/new" variant="primary" icon="plus">Add a client</ButtonLink> : undefined}>
          <p>{rights.clients ? "Add your first client: their company, the people you work with, and the services you're doing for them." : "Clients show here once an account manager adds them."}</p>
        </EmptyState>
      ) : (
        <>
          <Toolbar search={search} onSearch={setSearch} searchLabel="Search clients" people={people} person={manager} onPerson={setManager} />
          {groups.length ? (
            <BoardTable label="Clients" groups={groups} columns={columns} titleOf={(c) => c.name} titleIcon={(c) => <ClientMark name={c.name} colour={c.colour} />} titleLabel="Client" titleWidth={240} noun={["client", "clients"]} onOpen={(c) => go(`/clients/${c.id}`)} />
          ) : (
            <EmptyState icon="search" title="No clients match" action={<Button onClick={() => (setSearch(""), setManager(""))}>Clear the filters</Button>}>
              <p>Try another word or account manager.</p>
            </EmptyState>
          )}
          <Legend options={CLIENT_STATUSES} title="What the status colours mean" />
        </>
      )}
    </div>
  );
}
