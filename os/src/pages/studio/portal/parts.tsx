// Pieces the portal's pages share: a page's title and line, the loading
// and error states, project cards and the status words in their colours.
import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import { GROUP_SHADES, STATUS_FILLS } from "../../../../shared/products/studio/colours.ts";
import type { GroupColour, StatusColour } from "../../../../shared/products/studio/vocab.ts";
import { Icon } from "../../../components/Icons.tsx";
import { ProgressRing, Skeleton } from "../ui/index.ts";
import { isSignedOut, usePortal, type ProjectCard } from "./api.ts";
export function PageHead({ title, sub, children }: { title: string; sub: ReactNode; children?: ReactNode }) {
  return (
    <header className="pt-pagehead">
      {children}
      <h1 tabIndex={-1}>{title}</h1>
      <p className="pt-lead">{sub}</p>
    </header>
  );
}
/** While a page loads: grey rows (no heading yet, so screenshots wait); on a failure, what happened and what to do. */
export function PageState({ error, label }: { error: unknown; label: string }) {
  if (!error)
    return (
      <div className="pt-page">
        <div className="loading pt-sr" aria-hidden="true" />
        <Skeleton rows={6} label={label} />
      </div>
    );
  return (
    <section className="pt-page">
      <h1 tabIndex={-1}>{isSignedOut(error) ? "You've been signed out" : "This page couldn't load"}</h1>
      <p className="pt-lead">{isSignedOut(error) ? "Your sign-in on this device has ended. Reload the page to sign in again with a new link." : error instanceof Error ? error.message : "Try again in a moment."}</p>
      <button type="button" className="btn" data-variant="primary" onClick={() => location.reload()}>
        <span className="btn__label">Reload the page</span>
      </button>
    </section>
  );
}
/** A status in its colour, with its words (colour is never the only signal). */
export function Pill({ colour, children }: { colour: StatusColour; children: ReactNode }) {
  const f = STATUS_FILLS[colour] ?? STATUS_FILLS.grey;
  return (
    <span className="pt-pill" style={{ "--fill": f.fill, "--on-fill": f.text } as CSSProperties}>
      {children}
    </span>
  );
}
/** A stage's name with its colour's dot. */
export function StageTag({ name, colour }: { name: string; colour: GroupColour }) {
  const s = GROUP_SHADES[colour] ?? GROUP_SHADES.blue;
  return (
    <span className="pt-stage" style={{ "--g-strip": s.strip, "--g-title": s.title } as CSSProperties}>
      {name}
    </span>
  );
}
/** "Due 12 Jan" or "No due date". */
export const dueWords = (label: string) => (label ? `Due ${label}` : "No due date");
export function ProjectCards({ projects }: { projects: ProjectCard[] }) {
  const { base } = usePortal();
  return (
    <ul className="pt-cards">
      {projects.map((p) => (
        <li key={p.id}>
          <Link to={`${base}/projects/${p.id}`} className="pt-card">
            <div className="pt-card__top">
              <ProgressRing value={p.progress} label={`${p.name}: ${p.progress}% done`} size={60} colour="var(--brand)" />
              <div className="pt-card__name">
                <span className="pt-card__service">{p.service_label}</span>
                <h3>{p.name}</h3>
                <Pill colour={p.status_colour}>{p.status_label}</Pill>
              </div>
            </div>
            <dl className="pt-card__facts">
              <div>
                <dt>Now</dt>
                <dd>{p.stage ? <StageTag name={p.stage.name} colour={p.stage.colour} /> : p.status === "done" ? "Finished" : "Getting ready to start"}</dd>
              </div>
              <div>
                <dt>Next</dt>
                <dd>{p.next ? `${p.next.title}${p.next.due_label ? ` · ${p.next.due_label}` : ""}` : "Nothing else shared yet"}</dd>
              </div>
            </dl>
            <span className="pt-card__foot">
              {p.waiting_on_you > 0 ? (
                <span className="pt-card__you">
                  <Icon name="alert" /> {p.waiting_on_you} {p.waiting_on_you === 1 ? "step is" : "steps are"} waiting on you
                </span>
              ) : (
                <span>
                  {p.done} of {p.shared} shared {p.shared === 1 ? "step" : "steps"} done
                </span>
              )}
              <span className="pt-card__open" aria-hidden="true">
                Open <Icon name="chevronRight" />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
