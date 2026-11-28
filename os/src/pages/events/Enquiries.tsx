// Enquiries as a pipeline: New, Talking, Proposal sent, Won and Lost, with
// the budget in each column and follow-ups that are due shown in red. A
// list view searches every enquiry ever made.

import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { ENQUIRY_STATUSES } from "../../../shared/entities.ts";
import { moneyShort, num } from "../../../shared/format.ts";
import { useCan } from "../../app/boot.tsx";
import { useApi } from "../../lib/data.ts";
import { EntityList } from "../../components/EntityList.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Button, CopyButton, Empty, ErrorNote, Explained, Loading, PageHead, SearchBox, Segmented, Toolbar } from "../../components/ui.tsx";
import { followWords, OPEN_STAGES, shortDate, sourceLabel, typeLabel, type Enq } from "./common.tsx";
import { StageSelect, useStageChange } from "./stage.tsx";
import "./events.css";

const EMPTY: Record<string, string> = {
  new: "No new enquiries. They arrive from WhatsApp and your enquiry form.",
  contacted: "Move an enquiry here once you're talking to them.",
  proposal: "Enquiries with a proposal sent show here.",
  won: "Enquiries won in the last 60 days show here.",
  lost: "Enquiries lost in the last 60 days show here, with the reason.",
};

export function Enquiries() {
  const can = useCan();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "list" ? "list" : "board";
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHead
        title="Enquiries"
        sub={`Every lead from WhatsApp, your enquiry form and calls, from the first message to won or lost.${can("enquiries", "edit") ? " Move a card with the stage menu on it." : ""}`}
        actions={
          can("enquiries", "edit") && (
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
              New enquiry
            </Button>
          )
        }
      />
      <Toolbar>
        <Segmented label="Show enquiries as" value={view} options={[{ value: "board", label: "Board" }, { value: "list", label: "List" }]} onChange={(v) => setParams(v === "list" ? { view: "list" } : {}, { replace: true })} />
        {view === "board" && <SearchBox value={q} onChange={setQ} placeholder="Find a name, number or city" label="Find an enquiry on the board" />}
      </Toolbar>
      {view === "board" ? (
        <Board q={q} />
      ) : (
        <EntityList<Enq>
          entity="enquiry"
          to={(r) => `/enquiries/${r.id}`}
          empty={
            <Empty icon="spark" title="No enquiries yet">
              <p>They arrive from WhatsApp and your enquiry form, or add one from a call with New enquiry.</p>
            </Empty>
          }
        />
      )}
      <FormLink />
      <RecordDialog entity="enquiry" open={adding} onClose={() => setAdding(false)} exclude={["status", "lost_reason"]} onSaved={(r) => nav(`/enquiries/${r.id}`)} />
    </>
  );
}

function Board({ q }: { q: string }) {
  const can = useCan();
  const data = useApi<{ items: Rec<Enq>[]; today: string }>("/events/pipeline");
  const stage = useStageChange();
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const items = useMemo(
    () => (data.data?.items ?? []).filter((e) => !words.length || words.every((w) => [e.data.name, e.data.phone, e.data.city, typeLabel(e.data.event_type)].join(" ").toLowerCase().includes(w))),
    [data.data, q], // eslint-disable-line
  );
  if (data.isLoading) return <Loading />;
  if (data.error || !data.data) return <ErrorNote error={data.error} retry={() => void data.refetch()} />;
  const today = data.data.today;
  const editable = can("enquiries", "edit");
  return (
    <>
      {words.length > 0 && !items.length && <p className="muted">Nothing on the board matches "{q.trim()}". The list view searches older enquiries too.</p>}
      <div className="ev-board">
        {ENQUIRY_STATUSES.map((s) => {
          const col = sortColumn(
            items.filter((e) => e.data.status === s.value),
            s.value,
            today,
          );
          const total = col.reduce((sum, e) => sum + (e.data.budget ?? 0), 0);
          const closed = s.value === "won" || s.value === "lost";
          return (
            <section key={s.value} className="ev-col" data-tone={s.tone} aria-labelledby={`col-${s.value}`}>
              <header className="ev-col__head">
                <h2 id={`col-${s.value}`} className="ev-col__title">
                  <span className="ev-col__dot" aria-hidden="true" />
                  {s.label}
                  <span className="ev-col__count">{num(col.length)}</span>
                </h2>
                <p className="ev-col__sum">{[total ? `${moneyShort(total)} in budgets` : "", closed ? "Last 60 days" : ""].filter(Boolean).join(" · ") || "No budgets given"}</p>
              </header>
              {col.length ? (
                <ul className="ev-col__list">
                  {col.map((e) => (
                    <li key={e.id}>
                      <EnquiryCard e={e} today={today} editable={editable} onStage={stage.pick} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ev-col__empty">{EMPTY[s.value]}</p>
              )}
            </section>
          );
        })}
      </div>
      {stage.dialogs}
    </>
  );
}

/** Open stages: follow-ups that are due first, then the most recent. Closed: most recent. */
function sortColumn(items: Rec<Enq>[], status: string, today: string): Rec<Enq>[] {
  if (!OPEN_STAGES.includes(status)) return items;
  const due = (e: Rec<Enq>) => (e.data.follow_up && e.data.follow_up <= today ? e.data.follow_up : null);
  return [...items].sort((a, b) => {
    const da = due(a);
    const db = due(b);
    if (da && db) return da.localeCompare(db);
    if (da) return -1;
    if (db) return 1;
    return b.updated_at.localeCompare(a.updated_at);
  });
}

function EnquiryCard({ e, today, editable, onStage }: { e: Rec<Enq>; today: string; editable: boolean; onStage: (e: Rec<Enq>, status: string, revert: () => void) => void }) {
  const d = e.data;
  const open = OPEN_STAGES.includes(d.status);
  const due = open && !!d.follow_up && d.follow_up <= today;
  const what = [typeLabel(d.event_type), d.date ? shortDate(d.date, today) : "", d.guests ? `${num(d.guests)} guests` : ""].filter(Boolean).join(" · ");
  return (
    <article className="ev-card" data-due={due || undefined}>
      <div className="ev-card__top">
        <h3 className="ev-card__name">
          <Link to={`/enquiries/${e.id}`}>{d.name}</Link>
        </h3>
        {d.budget ? <span className="ev-card__budget num">{moneyShort(d.budget)}</span> : null}
      </div>
      {what && <p className="ev-card__what">{what}</p>}
      {d.status === "lost" && d.lost_reason && <p className="ev-card__note">{d.lost_reason}</p>}
      <div className="ev-card__meta">
        {d.source && <span className="ev-card__source">{sourceLabel(d.source)}</span>}
        {open && d.follow_up && (
          <span className="ev-follow" data-due={due ? (d.follow_up < today ? "late" : "today") : undefined}>
            {followWords(d.follow_up, today)}
          </span>
        )}
      </div>
      {editable && (
        <div className="ev-card__foot">
          <StageSelect enq={e} onPick={onStage} />
        </div>
      )}
    </article>
  );
}

/** The public enquiry form's address, to share. */
function FormLink() {
  const url = `${typeof window === "undefined" ? "" : window.location.origin}/enquire`;
  return (
    <section className="card ev-formlink" data-pad aria-label="Your enquiry form">
      <Explained why="Put this link on your website, Instagram bio and wedding portal profiles. Enquiries sent through it land on this board as New, with the date, guests and budget picked out.">
        {(id) => (
          <div className="ev-linkbar" aria-describedby={id}>
            <span className="ev-linkbar__label">Your enquiry form</span>
            <a className="ev-linkbar__url" href={url} target="_blank" rel="noreferrer">
              {url.replace(/^https?:\/\//, "")}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            <CopyButton value={url} label="Copy the enquiry form link" />
          </div>
        )}
      </Explained>
    </section>
  );
}
