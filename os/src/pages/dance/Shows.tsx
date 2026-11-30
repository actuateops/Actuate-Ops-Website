// Shows and competitions: the list with each one's countdown, and a show's
// page with its date and venue, rehearsals, the dances in running order
// with their dancers, and costume fees billed and paid.

import { useId, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { SHOW_KINDS, SHOW_STATUSES } from "../../../shared/products/dance/entities.ts";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { patch, post, qs } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Explained, KeyValues, Loading, PageHead, Progress, SearchBox, Stat, StatGrid, Status } from "../../components/ui.tsx";
import { ageLabel, Confirm, countdown, dayWord, labelOf, lower1, shortDate, timeRange, type Rehearsal, type Show, type ShowItem } from "./common.tsx";
import type { StudentRow } from "./Attendance.tsx";

type ShowCard = Rec<Show> & { days_to_go: number; dances: number; dancers: number; next_rehearsal: Rehearsal | null };

interface Dancer {
  id: string;
  student_id: string;
  name: string;
  costume_fee?: number | null;
  billed?: boolean;
  paid?: boolean;
}

interface ShowView {
  show: Rec<Show>;
  days_to_go: number;
  items: (Rec<ShowItem> & { dancers: Dancer[] })[];
  rehearsals: Rehearsal[];
  costumes: { total: number; billed: number; paid: number; to_bill: number } | null;
}

/** A calendar tile: month over day. */
function DateTile({ date, tone }: { date: string; tone?: "soon" }) {
  const month = formatDate(date).split(" ")[1] ?? "";
  return (
    <span className="dn-datetile" data-tone={tone} aria-hidden="true">
      <span className="dn-datetile__m">{month}</span>
      <span className="dn-datetile__d">{Number(date.slice(8, 10))}</span>
    </span>
  );
}

export function Shows() {
  const { today } = useBoot();
  const can = useCan();
  const [adding, setAdding] = useState(false);
  const q = useApi<{ items: ShowCard[] }>("/dance/shows");
  const items = q.data?.items ?? [];
  const coming = items.filter((s) => s.data.date >= today && s.data.status !== "cancelled");
  const past = items.filter((s) => !(s.data.date >= today && s.data.status !== "cancelled")).reverse();
  return (
    <>
      <PageHead
        title="Shows"
        sub="The annual show, competitions and performances: dances, dancers, rehearsals and costume fees."
        actions={
          can("shows", "edit") && (
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
              Add a show
            </Button>
          )
        }
      />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : !items.length ? (
        <Empty icon="star" title="No shows yet" action={can("shows", "edit") ? <Button icon="plus" onClick={() => setAdding(true)}>Add a show</Button> : undefined}>
          <p>Add the annual show or a competition with its date and venue, then its dances, dancers and rehearsals.</p>
        </Empty>
      ) : (
        <>
          <ul className="dn-showcards">
            {coming.map((s) => (
              <li key={s.id}>
                <ShowTile s={s} today={today} />
              </li>
            ))}
          </ul>
          {!coming.length && <p className="muted">No shows coming up.</p>}
          {past.length > 0 && (
            <Card title="Past and cancelled">
              <ul className="list">
                {past.map((s) => (
                  <li key={s.id}>
                    <div className="list__main">
                      <Link to={`/shows/${s.id}`} className="list__title">
                        {s.data.name}
                      </Link>
                      <span className="list__sub">{[labelOf("show", "kind", s.data.kind), shortDate(s.data.date, today, true), s.data.venue].filter(Boolean).join(" · ")}</span>
                    </div>
                    <span className="list__end">
                      <Status options={SHOW_STATUSES} value={s.data.status} />
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
      <RecordDialog entity="show" open={adding} onClose={() => setAdding(false)} exclude={["rehearsals"]} title="Add a show" intro="Add its rehearsals and dances on the show's page once it's saved." saveLabel="Add the show" />
    </>
  );
}

function ShowTile({ s, today }: { s: ShowCard; today: string }) {
  const soon = s.days_to_go <= 30;
  return (
    <Link to={`/shows/${s.id}`} className="dn-showcard" data-soon={soon || undefined}>
      <DateTile date={s.data.date} tone={soon ? "soon" : undefined} />
      <span className="dn-showcard__main">
        <span className="dn-showcard__top">
          <span className="dn-showcard__name">{s.data.name}</span>
          <span className="dn-soon">{countdown(s.data.date, today)}</span>
        </span>
        <span className="muted small">{[labelOf("show", "kind", s.data.kind), formatDate(s.data.date, { weekday: true, noYear: s.data.date.slice(0, 4) === today.slice(0, 4) }), s.data.time ? formatTime(s.data.time) : "", s.data.venue].filter(Boolean).join(" · ")}</span>
        <span className="muted small">
          {plural(s.dances, "dance")}, {plural(s.dancers, "dancer")}
          {s.next_rehearsal ? `. Next rehearsal ${lower1(dayWord(s.next_rehearsal.date, today))}, ${timeRange(s.next_rehearsal.start, s.next_rehearsal.end)}` : ""}
        </span>
        <span className="dn-showcard__status">
          <Status options={SHOW_STATUSES} value={s.data.status} />
        </span>
      </span>
    </Link>
  );
}

// ---------- One show ----------

export function ShowPage() {
  const { id = "" } = useParams();
  const q = useApi<ShowView>(`/dance/shows/${id}`);
  const back = { to: "/shows", label: "Shows" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Show" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Show" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <ShowBody key={id} v={q.data} />;
}

function ShowBody({ v }: { v: ShowView }) {
  const { today } = useBoot();
  const can = useCan();
  const toast = useToast();
  const [dialog, setDialog] = useState<"edit" | "rehearsals" | "dance" | "bill" | null>(null);
  const [danceId, setDanceId] = useState<string | null>(null);
  const [adding, setAdding] = useState<Rec<ShowItem> | null>(null);
  const bill = useAction(() => post<{ created: number; total: number }>(`/dance/shows/${v.show.id}/bill`));
  const s = v.show.data;
  const edit = can("shows", "edit");
  const c = v.costumes;
  const canBill = edit && can("fees", "edit") && !!c && c.to_bill > 0;
  const dancers = new Set(v.items.flatMap((i) => i.dancers.map((d) => d.student_id))).size;
  const next = v.rehearsals.find((r) => r.date >= today) ?? null;
  const sameYear = s.date.slice(0, 4) === today.slice(0, 4);

  return (
    <>
      <PageHead
        back={{ to: "/shows", label: "Shows" }}
        title={s.name}
        sub={
          <span className="dn-headsub">
            <Status options={SHOW_STATUSES} value={s.status} />
            <span>{[labelOf("show", "kind", s.kind), formatDate(s.date, { weekday: true, noYear: sameYear }), s.time ? formatTime(s.time) : "", s.venue].filter(Boolean).join(" · ")}</span>
          </span>
        }
        actions={
          <>
            {canBill && (
              <Button variant="primary" icon="receipt" onClick={() => setDialog("bill")}>
                Bill {plural(c!.to_bill, "costume")}
              </Button>
            )}
            {edit && (
              <Button icon="plus" onClick={() => setDialog("dance")}>
                Add a dance
              </Button>
            )}
            {edit && (
              <Button variant="quiet" icon="edit" onClick={() => setDialog("edit")}>
                Edit the show
              </Button>
            )}
          </>
        }
      />
      <StatGrid count={4}>
        <Stat label="Days to go" value={v.days_to_go >= 0 ? num(v.days_to_go) : "Done"} detail={formatDate(s.date, { weekday: true, long: true, noYear: sameYear })} />
        <Stat label="Dances" value={num(v.items.length)} detail={v.items.length ? `${num(v.items.reduce((t, i) => t + (i.data.minutes ?? 0), 0))} minutes in all` : "None added yet"} />
        <Stat label="Dancers" value={num(dancers)} detail={`${plural(v.items.reduce((t, i) => t + i.dancers.length, 0), "place")} across the dances`} />
        {c ? (
          <Stat label="Costume fees" value={moneyShort(c.paid)} tone={c.to_bill ? "warn" : undefined} detail={`paid of ${moneyShort(c.billed)} billed${c.to_bill ? `; ${plural(c.to_bill, "costume")} not billed yet` : ""}`} />
        ) : (
          <Stat label="Next rehearsal" value={next ? dayWord(next.date, today) : "None"} detail={next ? `${timeRange(next.start, next.end)}${next.place ? `, ${next.place}` : ""}` : "No rehearsals to come"} />
        )}
      </StatGrid>
      <div className="dn-daygrid">
        <div className="dn-col">
          <Card title="Running order" sub="Each dance with its batch and dancers. Families see their own child's dances on their page.">
            {/* The key sits above the dancers it explains, not after the last dance. */}
            {c && v.items.some((i) => i.dancers.length) && (
              <p className="muted small dn-showkey">
                <span className="dn-keydot" data-tone="good" aria-hidden="true" /> costume paid <span className="dn-keydot" data-tone="warn" aria-hidden="true" /> billed, not paid <span className="dn-keydot" aria-hidden="true" /> not billed yet
              </p>
            )}
            {v.items.length ? (
              <ol className="dn-dances">
                {v.items.map((it) => (
                  <li key={it.id} className="dn-dance">
                    <span className="dn-dance__n" aria-hidden="true">
                      {it.data.order ?? "·"}
                    </span>
                    <div className="dn-dance__main">
                      <div className="dn-dance__head">
                        <div>
                          <p className="dn-dance__name">{edit ? <button type="button" className="dn-linklike" onClick={() => setDanceId(it.id)}>{it.data.name}</button> : it.data.name}</p>
                          <p className="muted small">{[it.data.batch_name, it.data.minutes ? `${it.data.minutes} minutes` : "", it.data.song, c && it.data.costume_fee ? `costume ${money(it.data.costume_fee)}` : ""].filter(Boolean).join(" · ")}</p>
                        </div>
                        {edit && (
                          <Button size="small" icon="plus" onClick={() => setAdding(it)}>
                            Add dancers
                          </Button>
                        )}
                      </div>
                      {it.dancers.length ? (
                        <ul className="dn-dancers" aria-label={`Dancers in ${it.data.name}`}>
                          {it.dancers.map((d) => (
                            <DancerChip key={d.id} d={d} item={it.data.name} fees={!!c} edit={edit} />
                          ))}
                        </ul>
                      ) : (
                        <p className="muted small">No dancers yet.</p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty icon="star" title="No dances yet" action={edit ? <Button icon="plus" onClick={() => setDialog("dance")}>Add a dance</Button> : undefined}>
                <p>Add each dance with its batch, song and place in the running order, then its dancers.</p>
              </Empty>
            )}
          </Card>
        </div>
        <div className="dn-col">
          <Card
            title="Rehearsals"
            sub="Each dancer's family gets a reminder at 5 pm the day before."
            actions={
              edit && (
                <Button size="small" icon="edit" onClick={() => setDialog("rehearsals")}>
                  {v.rehearsals.length ? "Change rehearsals" : "Add rehearsals"}
                </Button>
              )
            }
          >
            {v.rehearsals.length ? (
              <ul className="list">
                {v.rehearsals.map((r) => (
                  <li key={r.id} data-past={r.date < today || undefined} className="dn-reh">
                    <span className="dn-at">{formatDate(r.date, { weekday: true, noYear: true })}</span>
                    <div className="list__main">
                      <span className="list__title">{timeRange(r.start, r.end)}</span>
                      <span className="list__sub">{[r.place, r.items ? `Dances: ${r.items}` : "Everyone", r.note].filter(Boolean).join(" · ")}</span>
                    </div>
                    {r.date < today && (
                      <span className="list__end">
                        <Badge>Done</Badge>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted dn-emptyline">No rehearsals yet. Add each one with its date, time and place.</p>
            )}
          </Card>
          {c && (
            <Card title="Costume fees" sub="One invoice per dancer for their dances' costumes.">
              <p className="dn-feebar__nums">
                <span className="num dn-big">{money(c.paid)}</span>
                <span className="muted"> paid of {money(c.billed)} billed</span>
              </p>
              {c.billed > 0 && <Progress value={c.paid} max={c.billed} label="Costume fees paid" />}
              <p className="muted small">
                {money(c.total)} in costumes across every dancer. {c.to_bill ? `${plural(c.to_bill, "costume")} not billed yet.` : "Every costume is billed."}
              </p>
              {canBill && (
                <Explained why="Makes one invoice per dancer for their costumes not billed yet, due in 14 days, billed to the parent for a child. They show on each family's page, and fee reminders follow if they're late.">
                  {(db) => (
                    <Button icon="receipt" aria-describedby={db} onClick={() => setDialog("bill")}>
                      Bill {plural(c.to_bill, "costume")}
                    </Button>
                  )}
                </Explained>
              )}
            </Card>
          )}
          <Card title="About the show">
            <KeyValues
              items={[
                ["Kind", labelOf("show", "kind", s.kind)],
                ["Date", formatDate(s.date, { weekday: true, long: true })],
                ["Starts at", s.time ? formatTime(s.time) : ""],
                ["Venue", s.venue],
                ["Address", s.address],
                ["Costume fee", c && s.costume_fee ? `${money(s.costume_fee)} for each dance` : ""],
                ["On the website", s.on_site ? "Yes, with a countdown" : "No"],
              ]}
            />
            {s.about && <p className="dn-pre dn-notesline">{s.about}</p>}
          </Card>
        </div>
      </div>

      <RecordDialog entity="show" id={v.show.id} open={dialog === "edit"} onClose={() => setDialog(null)} exclude={["rehearsals"]} title="Edit the show" canDelete={false} />
      <RecordDialog entity="show" id={v.show.id} open={dialog === "rehearsals"} onClose={() => setDialog(null)} only={["rehearsals"]} title="Rehearsals" intro="One row for each rehearsal. Leave Which dances empty when everyone comes." canDelete={false} />
      <RecordDialog entity="show_item" open={dialog === "dance"} onClose={() => setDialog(null)} initial={{ show_id: v.show.id, order: v.items.length + 1 }} exclude={["show_id"]} title="Add a dance" saveLabel="Add the dance" />
      <RecordDialog entity="show_item" id={danceId} open={!!danceId} onClose={() => setDanceId(null)} exclude={["show_id"]} title="Change this dance" />
      <DancersDialog show={v.show.id} item={adding} already={adding ? (v.items.find((i) => i.id === adding.id)?.dancers ?? []).map((d) => d.student_id) : []} onClose={() => setAdding(null)} />
      <Confirm
        open={dialog === "bill"}
        onClose={() => setDialog(null)}
        title={`Bill costumes for ${s.name}?`}
        confirmLabel="Make the invoices"
        busy={bill.isPending}
        onConfirm={async () => {
          try {
            const r = await bill.mutateAsync(undefined);
            toast(`${plural(r.created, "invoice")} made for costumes, ${money(r.total)} in all`);
            setDialog(null);
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't bill the costumes.", "error");
          }
        }}
      >
        <p>One invoice per dancer for the {plural(c?.to_bill ?? 0, "costume")} not billed yet, due in 14 days. They aren't sent from here; families see them on their page and in fee reminders.</p>
      </Confirm>
    </>
  );
}

function DancerChip({ d, item, fees, edit }: { d: Dancer; item: string; fees: boolean; edit: boolean }) {
  const toast = useToast();
  const [out, setOut] = useState(false);
  const withdraw = useAction(() => patch(`/r/show_entry/${d.id}`, { status: "out" }));
  const tone = !fees ? undefined : d.paid ? "good" : d.billed ? "warn" : "none";
  return (
    <li className="dn-dancer" data-tone={tone}>
      <Link to={`/students/${d.student_id}`}>{d.name}</Link>
      {fees && <span className="sr-only">{d.paid ? ", costume paid" : d.billed ? ", costume billed, not paid" : ", costume not billed"}</span>}
      {edit && (
        <button type="button" className="dn-dancer__x" aria-label={`Take ${d.name} out of ${item}`} onClick={() => setOut(true)}>
          <Icon name="close" />
        </button>
      )}
      <Confirm
        open={out}
        onClose={() => setOut(false)}
        title={`Take ${d.name} out of ${item}?`}
        confirmLabel="Take them out"
        danger
        busy={withdraw.isPending}
        onConfirm={async () => {
          try {
            await withdraw.mutateAsync(undefined);
            toast(`${d.name} is out of ${item}`);
            setOut(false);
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't change it.", "error");
          }
        }}
      >
        <p>They're marked as withdrawn from this dance.{d.billed ? " Their costume invoice stays as it is: cancel it in Billing if it shouldn't be paid." : ""}</p>
      </Confirm>
    </li>
  );
}

/** Choose dancers for one dance: the dance's batch first, or anyone by name. */
function DancersDialog({ show, item, already, onClose }: { show: string; item: Rec<ShowItem> | null; already: string[]; onClose: () => void }) {
  return item ? <DancersForm show={show} item={item} already={already} onClose={onClose} /> : null;
}

function DancersForm({ show, item, already, onClose }: { show: string; item: Rec<ShowItem>; already: string[]; onClose: () => void }) {
  const toast = useToast();
  const base = useId();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const batch = useApi<{ students: { id: string; name: string; age: number | null }[] }>(item.data.batch_id ? `/dance/batches/${item.data.batch_id}` : null);
  const found = useApi<{ items: StudentRow[] }>(q.trim().length >= 2 ? `/dance/students${qs({ q })}` : null, { placeholderData: (p) => p });
  const add = useAction((ids: string[]) => post<{ added: number }>(`/dance/shows/${show}/dancers`, { item_id: item.id, student_ids: ids }));
  const pool = useMemo(() => {
    const list: { id: string; name: string; age: number | null }[] = q.trim().length >= 2 ? (found.data?.items ?? []).map((s) => ({ id: s.id, name: s.name, age: s.age })) : (batch.data?.students ?? []);
    return list;
  }, [q, found.data, batch.data]);
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const fresh = pool.filter((s) => !already.includes(s.id));
  // Those who can still be added come first; the ones already in the dance follow, ticked.
  const shown = [...fresh, ...pool.filter((s) => already.includes(s.id))];
  const [error, setError] = useState<string | null>(null);
  const searching = q.trim().length >= 2;
  return (
    <Dialog open onClose={onClose} title={`Add dancers to ${item.data.name}`} description={item.data.batch_name ? `The ${item.data.batch_name} batch is listed first. Search to add anyone else.` : "Search for each dancer by name."} size="medium">
      <div className="dialog__body">
        <SearchBox value={q} onChange={setQ} placeholder="Search for a student" label="Search for a student" />
        {(searching ? found.isLoading : batch.isLoading) ? (
          <Loading />
        ) : !pool.length ? (
          <p className="muted">{searching ? "Nobody matches." : "Type a name to find students."}</p>
        ) : (
          <>
            <div className="dn-pickhead">
              <p className="muted small">
                {fresh.length
                  ? `${(searching ? plural(fresh.length, "match", "matches") : plural(fresh.length, "student"))} not in this dance yet`
                  : searching
                    ? "Everyone who matches is already in this dance."
                    : `Everyone in ${item.data.batch_name || "the batch"} is already in this dance. Search to add someone from another batch.`}
              </p>
              {fresh.length > 1 && (
                <Button size="small" variant="quiet" className="dn-fixbtn" onClick={() => setPicked(picked.size === fresh.length ? new Set() : new Set(fresh.map((s) => s.id)))}>
                  {picked.size === fresh.length ? "Choose none" : `Choose all ${num(fresh.length)}`}
                </Button>
              )}
            </div>
            <ul className="dn-picklist">
              {shown.map((s) => {
                const isIn = already.includes(s.id);
                return (
                  <li key={s.id}>
                    <label className="check" htmlFor={`${base}-${s.id}`}>
                      <input id={`${base}-${s.id}`} type="checkbox" checked={isIn || picked.has(s.id)} disabled={isIn} onChange={() => toggle(s.id)} />
                      <span>
                        {s.name}
                        <span className="muted small">{[ageLabel(s.age), isIn ? "already dancing" : ""].filter(Boolean).map((x) => ` · ${x}`).join("")}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            className="dn-fixbtn"
            busy={add.isPending}
            onClick={async () => {
              setError(null);
              if (!picked.size) return setError("Tick at least one dancer first.");
              try {
                const r = await add.mutateAsync([...picked]);
                toast(`${plural(r.added, "dancer")} added to ${item.data.name}`);
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Couldn't add them.");
              }
            }}
          >
            {picked.size ? `Add ${plural(picked.size, "dancer")}` : "Add the dancers"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export const showKind = (k: string) => SHOW_KINDS.find((x) => x.value === k)?.label ?? k;
