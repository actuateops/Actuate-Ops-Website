// One enquiry: what they asked for, the next step (follow-up date and who's
// handling it), notes, and its proposals. Main actions sit at the top.

import { useEffect, useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { ENQUIRY_STATUSES } from "../../../shared/entities.ts";
import { addDays, formatDate } from "../../../shared/dates.ts";
import { money, num, phone } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useList, useRec, useSaveRec, useUserName } from "../../lib/data.ts";
import { UserSelect } from "../../components/fields.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, Card, Empty, ErrorNote, KeyValues, Loading, Note, PageHead, Status } from "../../components/ui.tsx";
import { countdown, localStamp, OPEN_STAGES, shortDate, sourceLabel, statusesOf, typeLabel, useSettled, type Enq, type Prop } from "./common.tsx";
import { useStageChange } from "./stage.tsx";
import "./events.css";

export function Enquiry() {
  const { id = "" } = useParams();
  const rec = useRec<Enq>("enquiry", id);
  const back = { to: "/enquiries", label: "Enquiries" };
  if (rec.isLoading)
    return (
      <>
        <PageHead title="Enquiry" back={back} />
        <Loading />
      </>
    );
  if (rec.error || !rec.data)
    return (
      <>
        <PageHead title="Enquiry" back={back} />
        <ErrorNote error={rec.error} retry={() => void rec.refetch()} />
      </>
    );
  return <EnquiryPage key={id} rec={rec.data} />;
}

function EnquiryPage({ rec }: { rec: Rec<Enq> }) {
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const hint = useId();
  const stage = useStageChange();
  const [editing, setEditing] = useState(false);
  const d = rec.data;
  const today = boot.today;
  const open = OPEN_STAGES.includes(d.status);
  const canEdit = can("enquiries", "edit");
  const canWin = canEdit && can("events", "edit");
  const canPropose = can("proposals", "edit");
  const proposals = useList<Prop>("proposal", { parent: rec.id, sort: "-updated", limit: 20 }, can("proposals"));
  const makeProposal = useAction(() => post<Rec<Prop>>("/r/proposal", { enquiry_id: rec.id, items: [] }));
  const chat = useAction(() => post<{ id: string }>("/conversations", { phone: d.phone, name: d.name }));
  const findEvent = useAction(() => post<{ event_id: string }>(`/events/enquiries/${rec.id}/won`));
  const save = useSaveRec<Enq>("enquiry");
  const linkedEvent = proposals.data?.items.find((p) => p.data.event_id)?.data.event_id ?? null;

  const fail = (err: unknown, fallback: string) => toast(err instanceof Error ? err.message : fallback, "error");
  const propose = async () => {
    try {
      const p = await makeProposal.mutateAsync(undefined);
      nav(`/proposals/${p.id}`);
    } catch (err) {
      fail(err, "Couldn't start the proposal.");
    }
  };
  const openChat = async () => {
    try {
      const c = await chat.mutateAsync(undefined);
      nav(`/messages/${c.id}`);
    } catch (err) {
      fail(err, "Couldn't open the chat.");
    }
  };
  const openEvent = async () => {
    if (linkedEvent) return nav(`/events/${linkedEvent}`);
    try {
      const r = await findEvent.mutateAsync(undefined);
      nav(`/events/${r.event_id}`);
    } catch (err) {
      fail(err, "Couldn't open the event.");
    }
  };
  const reopen = async () => {
    try {
      await save.mutateAsync({ id: rec.id, data: { status: "contacted" } });
      toast(`${d.name} is back in Talking`);
    } catch (err) {
      fail(err, "Couldn't reopen it.");
    }
  };

  const facts = [typeLabel(d.event_type), d.date ? shortDate(d.date, today, true) : "", d.guests ? `${num(d.guests)} guests` : "", d.city].filter(Boolean).join(" · ");

  return (
    <>
      <PageHead
        back={{ to: "/enquiries", label: "Enquiries" }}
        title={d.name}
        sub={
          <span className="ev-headsub">
            <Status options={ENQUIRY_STATUSES} value={d.status} />
            {facts && <span>{facts}</span>}
          </span>
        }
        actions={
          <>
            {open && canPropose && (
              <Button variant="primary" icon="file" busy={makeProposal.isPending} onClick={() => void propose()}>
                Make a proposal
              </Button>
            )}
            {d.status === "won" && can("events") && (
              <Button variant="primary" icon="arrowRight" busy={findEvent.isPending} onClick={() => void openEvent()}>
                Open the event
              </Button>
            )}
            {open && canWin && (
              <Button icon="check" aria-describedby={hint} onClick={() => stage.markWon(rec)}>
                Mark as won
              </Button>
            )}
            {open && canEdit && (
              <Button aria-describedby={hint} onClick={() => stage.markLost(rec)}>
                Mark as lost
              </Button>
            )}
            {d.status === "lost" && canEdit && (
              <Button busy={save.isPending} onClick={() => void reopen()}>
                Reopen the enquiry
              </Button>
            )}
            {d.phone && can("messages", "edit") && (
              <Button icon="chat" busy={chat.isPending} onClick={() => void openChat()}>
                Message on WhatsApp
              </Button>
            )}
            {canEdit && (
              <Button variant="quiet" icon="edit" onClick={() => setEditing(true)}>
                Edit enquiry
              </Button>
            )}
          </>
        }
      />
      {open && canWin && (
        <p className="ev-hint" id={hint}>
          Mark as won when they confirm: it adds them as a customer and starts their event in Events. Mark as lost asks why, so reports can show what to change.
        </p>
      )}
      {d.status === "won" && (
        <Note tone="good" icon="check">
          Won. {d.name} is a customer now and their {typeLabel(d.event_type).toLowerCase() || "event"} is in Events.
        </Note>
      )}
      {d.status === "lost" && (
        <Note tone="neutral">
          Lost{d.lost_reason ? `: ${d.lost_reason}` : ""}. {canEdit ? "If they come back, reopen it and it returns to Talking." : ""}
        </Note>
      )}
      <div className="grid-3">
        <div className="ev-stack">
          <Card title="Their message" sub={[d.source ? `Came from ${sourceLabel(d.source)}` : "", localStamp(rec.created_at, boot.tz, today)].filter(Boolean).join(", ")}>
            {d.message ? <blockquote className="ev-quote">{d.message}</blockquote> : <p className="muted">No message was saved with it. Add what they asked for to the notes.</p>}
          </Card>
          {can("proposals") && (
            <Card title="Proposals" sub="Priced from your price list. You see the margin; the customer sees prices only." pad={false} className="ev-tablecard">
              {proposals.isLoading ? (
                <div className="ev-pad">
                  <Loading />
                </div>
              ) : proposals.data?.items.length ? (
                <ul className="list ev-list ev-list--pad ev-list--stack">
                  {proposals.data.items.map((p) => (
                    <li key={p.id}>
                      <div className="list__main">
                        <Link className="list__title" to={`/proposals/${p.id}`}>
                          {p.data.title}
                        </Link>
                        <span className="list__sub">{[p.data.number, p.data.valid_until ? `valid until ${shortDate(p.data.valid_until, today)}` : ""].filter(Boolean).join(", ")}</span>
                      </div>
                      <span className="list__end">
                        <span className="num ev-amt">{money(p.amount ?? 0)}</span>
                        <Status options={statusesOf("proposal")} value={p.data.status} />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty icon="file" title="No proposal yet">
                  <p>{open && canPropose ? "Make a proposal from your price list with the button at the top." : "Proposals made for this enquiry show here."}</p>
                </Empty>
              )}
            </Card>
          )}
          <Notes rec={rec} editable={canEdit} />
        </div>
        <div className="ev-stack">
          <NextStep rec={rec} today={today} editable={canEdit && open} />
          <Card title="Details">
            <KeyValues
              items={[
                ["Event", typeLabel(d.event_type)],
                ["Date", d.date ? `${formatDate(d.date, { weekday: true })}, ${countdown(d.date, d.date, today).toLowerCase()}` : ""],
                ["Guests", d.guests ? num(d.guests) : ""],
                ["Budget", d.budget ? money(d.budget) : ""],
                ["City", d.city],
                ["Venue", d.venue],
                ["Mobile", d.phone ? <a href={`tel:${d.phone}`}>{phone(d.phone)}</a> : ""],
                ["Email", d.email ? <a href={`mailto:${d.email}`}>{d.email}</a> : ""],
                ["Came from", sourceLabel(d.source)],
              ]}
            />
          </Card>
        </div>
      </div>
      <RecordDialog entity="enquiry" id={rec.id} open={editing} onClose={() => setEditing(false)} exclude={["status"]} title="Edit enquiry" />
      {stage.dialogs}
    </>
  );
}

function Notes({ rec, editable }: { rec: Rec<Enq>; editable: boolean }) {
  const id = useId();
  const toast = useToast();
  const save = useSaveRec<Enq>("enquiry");
  const saved = rec.data.notes ?? "";
  const [text, setText] = useState(saved);
  useEffect(() => setText(rec.data.notes ?? ""), [rec.data.notes]);
  return (
    <Card title="Notes" sub="For your team: what they want, who you spoke to, what you promised.">
      {editable ? (
        <form
          className="ev-notes"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await save.mutateAsync({ id: rec.id, data: { notes: text } });
              toast("Notes saved");
            } catch (err) {
              toast(err instanceof Error ? err.message : "Couldn't save the notes.", "error");
            }
          }}
        >
          <label htmlFor={id} className="sr-only">
            Notes
          </label>
          <textarea id={id} rows={4} value={text} maxLength={8000} placeholder="Nothing yet" onChange={(e) => setText(e.target.value)} />
          <div>
            <Button type="submit" size="small" variant="primary" disabled={text === saved} busy={save.isPending}>
              Save notes
            </Button>
          </div>
        </form>
      ) : saved ? (
        <p className="ev-pre">{saved}</p>
      ) : (
        <p className="muted">No notes yet.</p>
      )}
    </Card>
  );
}

const QUICK: [string, number][] = [
  ["Today", 0],
  ["Tomorrow", 1],
  ["In 3 days", 3],
  ["Next week", 7],
];

/** The follow-up date and who's handling it, changed in place. */
function NextStep({ rec, today, editable }: { rec: Rec<Enq>; today: string; editable: boolean }) {
  const userName = useUserName();
  if (!editable)
    return (
      <Card title="Next step">
        <KeyValues
          items={[
            ["Follow up on", rec.data.follow_up ? shortDate(rec.data.follow_up, today, true) : <span className="muted">Not set</span>],
            ["Handled by", userName(rec.data.owner) || <span className="muted">Nobody yet</span>],
          ]}
        />
      </Card>
    );
  return <NextStepEditor rec={rec} today={today} />;
}

function NextStepEditor({ rec, today }: { rec: Rec<Enq>; today: string }) {
  const toast = useToast();
  const userName = useUserName();
  const save = useSaveRec<Enq>("enquiry");
  const dateId = useId();
  const ownerId = useId();
  const [follow, setFollow] = useState(rec.data.follow_up ?? "");
  const [owner, setOwner] = useState(rec.data.owner ?? "");
  useEffect(() => setFollow(rec.data.follow_up ?? ""), [rec.data.follow_up]);
  useEffect(() => setOwner(rec.data.owner ?? ""), [rec.data.owner]);
  const put = async (data: Partial<Enq>, message: string) => {
    try {
      await save.mutateAsync({ id: rec.id, data });
      toast(message);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't save that.", "error");
    }
  };
  const setFollowUp = (v: string) => {
    if (v === (rec.data.follow_up ?? "")) return;
    void put({ follow_up: v }, v ? `Follow-up set for ${shortDate(v, today, true)}` : "Follow-up cleared");
  };
  const settleDate = useSettled<string>(setFollowUp, 800);
  const settleOwner = useSettled<string>((v) => {
    if (v === (rec.data.owner ?? "")) return;
    void put({ owner: v }, v ? `${userName(v) || "They're"} handling it now` : "Nobody's handling it now");
  });
  return (
    <Card title="Next step" sub="The follow-up shows on Today on that date. Changes save on their own.">
      <div className="ev-stack ev-stack--tight">
        <div className="field">
          <label htmlFor={dateId} className="field__label">
            Follow up on
          </label>
          <input
            id={dateId}
            type="date"
            value={follow}
            onChange={(e) => {
              setFollow(e.target.value);
              settleDate(e.target.value);
            }}
          />
          <div className="chips" role="group" aria-label="Quick follow-up dates">
            {QUICK.map(([label, n]) => {
              const v = addDays(today, n);
              return (
                <button
                  key={label}
                  type="button"
                  className="chip"
                  aria-pressed={follow === v}
                  onClick={() => {
                    setFollow(v);
                    setFollowUp(v);
                  }}
                >
                  {label}
                </button>
              );
            })}
            <button
              type="button"
              className="chip"
              disabled={!follow}
              onClick={() => {
                setFollow("");
                setFollowUp("");
              }}
            >
              Clear
            </button>
          </div>
        </div>
        <div className="field">
          <label htmlFor={ownerId} className="field__label">
            Handled by
          </label>
          <UserSelect
            id={ownerId}
            value={owner}
            onChange={(v) => {
              setOwner(v);
              settleOwner(v);
            }}
          />
        </div>
      </div>
    </Card>
  );
}
