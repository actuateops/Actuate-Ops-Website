// A client's page (/clients/:id and /clients/:id/<tab>): where you are
// (Clients › client), the client's name, status, account manager, city and
// website, with the rest under "More details"; then tabs: Projects (cards
// that open each board), Contacts, Details, and every tab features add
// (clientTabs() in slots.ts).
import { useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { useCan } from "../../../app/boot.tsx";
import { ButtonLink, ErrorNote, KeyValues, Money, More } from "../../../components/ui.tsx";
import { useToast } from "../../../components/Toast.tsx";
import { ApiError, patch } from "../../../lib/api.ts";
import { useApi } from "../../../lib/data.ts";
import { CLIENT_STATUSES } from "../../../../shared/products/studio/entities/clients.ts";
import { PROJECT_STATUSES } from "../../../../shared/products/studio/entities/projects.ts";
import { GROUP_SHADES } from "../../../../shared/products/studio/colours.ts";
import type { GroupColour } from "../../../../shared/products/studio/vocab.ts";
import { Breadcrumbs, DateCell, EmptyState, PeopleCell, ProgressRing, Skeleton, StatusPill } from "../ui/index.ts";
import { clientTabs } from "../slots.ts";
import { ClientMark, serviceLabel } from "../projects/cells.tsx";
import type { Person, ProjectView, Rights } from "../projects/data.ts";
import { ContactsTab, type ContactView } from "./ContactsTab.tsx";
import { DetailsTab } from "./DetailsTab.tsx";
import "../projects/projects.css";
export interface ClientData {
  client: Record<string, unknown> & { id: string; name: string; status: string; colour: GroupColour; manager: string; city: string; website: string; industry: string };
  contacts: ContactView[];
  projects: (ProjectView & { items: number; done: number; current_stage: { name: string; colour: GroupColour } | null; next_due: string })[];
  people: Person[];
  rights: Rights;
  projects_visible: boolean;
  today: string;
}
export const clientPath = (id: string) => `/studio/clients/${id}`;
/** A client's change, shown at once and put back with a toast if it fails. */
export function useClientChange(id: string) {
  const qc = useQueryClient();
  const toast = useToast();
  return async (change: Record<string, unknown>, what = "save that change"): Promise<boolean> => {
    const key = ["api", clientPath(id)];
    const before = qc.getQueryData<ClientData>(key);
    qc.setQueryData<ClientData>(key, (d) => (d ? { ...d, client: { ...d.client, ...change } } : d));
    try {
      const r = await patch<{ client: ClientData["client"] }>(`/studio/clients/${id}`, change);
      qc.setQueryData<ClientData>(key, (d) => (d ? { ...d, client: r.client } : d));
      void qc.invalidateQueries({ queryKey: ["api"], predicate: (x) => x.queryKey[1] !== clientPath(id) });
      return true;
    } catch (e) {
      if (before) qc.setQueryData(key, before);
      toast(`Couldn't ${what}: ${e instanceof Error ? e.message : "something went wrong."} The change was undone.`, "error");
      return false;
    }
  };
}
const BUILT_IN = [
  { id: "projects", label: "Projects" },
  { id: "contacts", label: "Contacts" },
  { id: "details", label: "Details" },
];
export function ClientPage() {
  const { id = "", tab = "projects" } = useParams();
  const can = useCan();
  const q = useApi<ClientData>(clientPath(id));
  const change = useClientChange(id);
  if (q.isPending) return <Skeleton rows={6} label="Loading the client" />;
  if (q.error)
    return q.error instanceof ApiError && q.error.status === 404 ? (
      <EmptyState icon="users" title="This client doesn't exist, or it was deleted" action={<ButtonLink to="/clients">Open every client</ButtonLink>}>
        <p>Pick them again from the Clients board.</p>
      </EmptyState>
    ) : (
      <ErrorNote error={q.error} retry={() => void q.refetch()} />
    );
  const d = q.data;
  const c = d.client;
  const edit = d.rights.clients;
  const extra = clientTabs().filter((t) => can(t.module));
  const tabs = [...BUILT_IN.filter((t) => t.id !== "projects" || d.projects_visible), ...extra.map((t) => ({ id: t.id, label: t.label }))];
  const current = tabs.find((t) => t.id === tab) ?? tabs[0]!;
  const site = typeof c.website === "string" && /^https?:\/\//i.test(c.website) ? c.website : "";
  return (
    <div className="sx-page sx-client-page">
      <Breadcrumbs items={[{ label: "Clients", to: "/clients" }, { label: c.name }]} />
      <header className="sx-head sx-head--client">
        <ClientMark name={c.name} colour={c.colour} size={52} />
        <div className="sx-head__titles">
          <h1 className="sx-title">{c.name}</h1>
          <p className="sx-head__sub">Everything for this client: their projects, the people you work with, and their details.</p>
        </div>
      </header>
      <dl className="sx-facts">
        <div>
          <dt>Status</dt>
          <dd className="sx-facts__fill">
            <StatusPill value={c.status} options={CLIENT_STATUSES} label="Client status" onChange={edit ? (v) => void change({ status: v }, "change the status") : undefined} />
          </dd>
        </div>
        <div>
          <dt>Account manager</dt>
          <dd>
            <PeopleCell value={c.manager ? [c.manager] : []} people={d.people} label="Account manager" onChange={edit ? (v) => void change({ manager: v[0] ?? "" }, "change the account manager") : undefined} />
          </dd>
        </div>
        <div>
          <dt>City</dt>
          <dd>{c.city || "Not given"}</dd>
        </div>
        <div>
          <dt>Website</dt>
          <dd>
            {site ? (
              <a href={site} target="_blank" rel="noopener noreferrer">
                {site.replace(/^https?:\/\//i, "").replace(/\/$/, "")}
              </a>
            ) : (
              "Not given"
            )}
          </dd>
        </div>
      </dl>
      <More label="More details">
        <KeyValues
          items={[
            ["Industry", c.industry as string],
            ["Email for bills", c.email as string],
            ["Phone for bills", c.phone as string],
            ["GSTIN", c.gstin as string],
            ["Address for bills", c.address as string],
            ["Welcome message in the portal", c.portal_welcome as string],
            ["Internal notes (only your team sees these)", c.notes as string],
          ]}
        />
        {edit && (
          <p className="sx-hint">
            Change these on the <Link to={`/clients/${id}/details`}>Details</Link> tab.
          </p>
        )}
      </More>
      <nav className="sx-pagetabs" aria-label={`Parts of ${c.name}'s page`}>
        {tabs.map((t) => (
          <Link key={t.id} to={t.id === "projects" ? `/clients/${id}` : `/clients/${id}/${t.id}`} aria-current={current.id === t.id ? "page" : undefined}>
            {t.label}
            {t.id === "projects" && <span className="sx-pagetabs__n">{d.projects.length}</span>}
            {t.id === "contacts" && <span className="sx-pagetabs__n">{d.contacts.length}</span>}
          </Link>
        ))}
      </nav>
      <section aria-label={current.label} className="sx-tabpanel">
        {current.id === "projects" ? <ProjectsTab d={d} /> : current.id === "contacts" ? <ContactsTab data={d} /> : current.id === "details" ? <DetailsTab data={d} /> : extra.find((t) => t.id === current.id)?.element(id)}
      </section>
    </div>
  );
}
/** The client's projects as cards: service, status, progress, the stage the work is in and the next due date. */
function ProjectsTab({ d }: { d: ClientData }) {
  if (!d.projects.length)
    return (
      <EmptyState icon="briefcase" title="No projects for this client yet" action={<ButtonLink to="/projects">Open every project</ButtonLink>}>
        <p>Projects are made from a service playbook when a client is added, with their stages, items and dates filled in.</p>
      </EmptyState>
    );
  return (
    <ul className="sx-cards">
      {d.projects.map((p) => (
        <li key={p.id}>
          <Link to={`/projects/${p.id}`} className="sx-pcard">
            <span className="sx-pcard__top">
              <span className="sx-chip">{serviceLabel(p.service)}</span>
              <StatusPill value={p.status} options={PROJECT_STATUSES} label="Project status" />
            </span>
            <span className="sx-pcard__body">
              <span className="sx-pcard__titles">
                <span className="sx-pcard__name">{p.name}</span>
                <span className="sx-pcard__line">
                  {p.done} of {p.items} items done
                </span>
              </span>
              <ProgressRing value={p.progress} label={`${p.name} progress`} size={58} />
            </span>
            <span className="sx-pcard__facts">
              <span>
                <span className="sx-pcard__k">Stage now</span>
                {p.current_stage ? (
                  <span className="sx-stage" style={{ ["--g-strip" as string]: GROUP_SHADES[p.current_stage.colour].strip }}>
                    {p.current_stage.name}
                  </span>
                ) : (
                  "No stages yet"
                )}
              </span>
              <span>
                <span className="sx-pcard__k">Next due</span>
                {p.next_due ? <DateCell value={p.next_due} today={d.today} /> : "Nothing open"}
              </span>
              <span>
                <span className="sx-pcard__k">Lead</span>
                <PeopleCell value={p.lead ? [p.lead] : []} people={d.people} label="Project lead" />
              </span>
              {d.rights.billing && p.fee != null && (
                <span>
                  <span className="sx-pcard__k">{p.billing === "monthly" ? "Fee a month" : "Fee"}</span>
                  <Money value={p.fee} />
                </span>
              )}
            </span>
            <span className="sx-pcard__open">Open the board</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
