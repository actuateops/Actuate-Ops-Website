// The portal's home: a greeting, "Needs you" (from every feature, soonest
// first, each with its date and button), the client's projects, and what
// we've shared lately.
import { Link } from "react-router";
import { formatDate } from "../../../../shared/dates.ts";
import { Icon } from "../../../components/Icons.tsx";
import { EmptyState, isOverdue } from "../ui/index.ts";
import { portalPath, usePortal, usePortalData, type PortalHome } from "./api.ts";
import { PageHead, PageState, ProjectCards } from "./parts.tsx";
function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
export function Home() {
  const { me, base } = usePortal();
  const q = usePortalData<PortalHome>("/home");
  if (!q.data) return <PageState error={q.error} label="Loading your portal" />;
  const d = q.data;
  const firstProject = d.projects[0];
  return (
    <div className="pt-page">
      <PageHead title={`${greeting()}, ${me.contact.first_name}`} sub={me.client.welcome || `Here's where your work with ${me.agency.name} stands: what needs you, your projects and our latest updates.`} />
      <section className="pt-section" aria-labelledby="pt-needs">
        <div className="pt-section__head">
          <h2 id="pt-needs">Needs you</h2>
          {d.needs_you.length > 0 && <span className="pt-count">{d.needs_you.length}</span>}
        </div>
        {d.needs_you.length ? (
          <ul className="pt-needs">
            {d.needs_you.map((n) => {
              const late = isOverdue(n.due, d.today, false);
              return (
                <li key={n.id} className="pt-need" data-late={late || undefined}>
                  <div className="pt-need__words">
                    <span className="pt-need__kind">
                      {n.kind}
                      {n.project ? ` · ${n.project}` : ""}
                    </span>
                    <h3>{n.title}</h3>
                    {n.detail && <p>{n.detail}</p>}
                    <span className="pt-need__due">
                      <Icon name={late ? "alert" : "calendar"} />
                      {late ? `Overdue: it was needed by ${formatDate(n.due!)}` : n.due ? `Needed by ${n.due_label}` : "No date set"}
                    </span>
                  </div>
                  <Link className="btn pt-need__go" data-variant="primary" to={portalPath(base, n.action.to)}>
                    <span className="btn__label">{n.action.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState icon="check" title="Nothing needs you right now">
            When we need an answer, an approval or something from you, it shows here first, with the date we need it by.
          </EmptyState>
        )}
      </section>
      <section className="pt-section" aria-labelledby="pt-projects">
        <div className="pt-section__head">
          <h2 id="pt-projects">Your projects</h2>
          {d.projects.length > 1 && (
            <Link className="pt-more-link" to={`${base}/projects`}>
              See all
            </Link>
          )}
        </div>
        {d.projects.length ? (
          <ProjectCards projects={d.projects} />
        ) : (
          <EmptyState icon="briefcase" title="No projects here yet">
            When we start work for {me.client.name}, each project shows here with its progress and what's next.
          </EmptyState>
        )}
      </section>
      <section className="pt-section" aria-labelledby="pt-updates">
        <div className="pt-section__head">
          <h2 id="pt-updates">Recent updates</h2>
        </div>
        {d.updates.length ? (
          <ol className="pt-updates">
            {d.updates.map((u) => (
              <li key={u.id}>
                <span className="pt-updates__dot" aria-hidden="true" />
                <div>
                  <p className="pt-updates__title">{u.to ? <Link to={portalPath(base, u.to)}>{u.title}</Link> : u.title}</p>
                  <p className="pt-updates__meta">
                    {formatDate(u.at.slice(0, 10))}
                    {u.project ? ` · ${u.project}` : ""}
                  </p>
                  {u.text && <p>{u.text}</p>}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState icon="clock" title="No updates yet">
            {firstProject ? `As we finish steps on ${firstProject.name} and your other projects, they show here.` : "As we finish steps on your projects, they show here."}
          </EmptyState>
        )}
      </section>
    </div>
  );
}
