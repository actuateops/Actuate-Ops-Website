// Free trials: who's coming for a trial class, who came and is waiting to
// hear back, and who joined, with how well trials turn into students and
// where they come from. Book one at the desk, mark who came, and join them
// (the student, their enrolment and the first invoice) in one step.

import { useState } from "react";
import { Link } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatTime } from "../../../shared/dates.ts";
import { num, phone, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { del, patch } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { BarList } from "../../components/Charts.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Loading, PageHead, Stat, StatGrid } from "../../components/ui.tsx";
import { ageLabel, Confirm, dayWord, labelOf, lower1, pct, useLocalNow, type Trial } from "./common.tsx";
import { JoinDialog, TrialDialog } from "./TrialDialogs.tsx";

type Item = Rec<Trial> & { learner: string; status_label: string };

interface TrialsData {
  from: string;
  to: string;
  items: Item[];
  /** held: of those booked, the ones whose class has been; the rest are still to come today. */
  stats: { days: number; booked: number; held: number; came: number; no_show: number; joined: number; show_rate: number | null; conversion: number | null; by_source: { source: string; booked: number; joined: number }[] };
}

const TONE: Record<string, "info" | "brand" | "bad" | "good" | "neutral"> = { booked: "info", attended: "brand", no_show: "bad", joined: "good", not_joined: "neutral" };

export function Trials() {
  const can = useCan();
  const [booking, setBooking] = useState(false);
  const q = useApi<TrialsData>("/dance/trials", { refetchInterval: 60_000 });
  const head = (
    <PageHead
      title="Free trials"
      sub="Trial classes booked on WhatsApp, the website or at the desk: who's coming, who came and is waiting to hear back, and who joined."
      actions={
        can("trials", "edit") && (
          <Button variant="primary" icon="plus" onClick={() => setBooking(true)}>
            Book a free trial
          </Button>
        )
      }
    />
  );
  if (q.isLoading)
    return (
      <>
        {head}
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        {head}
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return (
    <>
      {head}
      <TrialsBody d={q.data} onBook={() => setBooking(true)} />
      <TrialDialog open={booking} onClose={() => setBooking(false)} />
    </>
  );
}

function TrialsBody({ d, onBook }: { d: TrialsData; onBook: () => void }) {
  const { today } = useBoot();
  const can = useCan();
  const s = d.stats;
  const coming = d.items.filter((t) => t.data.status === "booked" && t.data.date >= today).sort((a, b) => `${a.data.date}${a.data.time}`.localeCompare(`${b.data.date}${b.data.time}`));
  const follow = d.items.filter((t) => (t.data.status === "booked" && t.data.date < today) || t.data.status === "attended" || t.data.status === "no_show").sort((a, b) => b.data.date.localeCompare(a.data.date));
  const settled = d.items.filter((t) => t.data.status === "joined" || t.data.status === "not_joined").sort((a, b) => b.data.date.localeCompare(a.data.date));
  const days = [...new Set(coming.map((t) => t.data.date))];
  return (
    <>
      <StatGrid count={4}>
        <Stat label={`Booked, last ${s.days} days`} value={num(s.booked)} detail={s.booked > s.held ? `${num(s.booked - s.held)} of them still to come today` : s.booked ? "Every one has had its class" : "None booked yet"} />
        <Stat label="Came" value={num(s.came)} detail={s.show_rate === null ? "Shows once trials have happened" : `${pct(s.show_rate)} of those booked turned up`} />
        <Stat label="Joined" value={num(s.joined)} tone={s.joined ? "good" : undefined} detail={s.conversion === null ? "Shows once someone has come" : `${pct(s.conversion)} of those who came`} />
        <Stat label="Didn't come" value={num(s.no_show)} tone={s.no_show ? "warn" : undefined} detail="A follow-up goes the next day" />
      </StatGrid>
      <div className="dn-daygrid">
        <div className="dn-col">
          <Card title="Coming up" sub="Booked trials from today, by day. A reminder goes at 6 pm the evening before.">
            {coming.length ? (
              <div className="dn-split">
                {days.map((day) => (
                  <section key={day} aria-labelledby={`dn-tc-${day}`}>
                    <h3 id={`dn-tc-${day}`} className="dn-label">
                      {dayWord(day, today)}
                    </h3>
                    <ul className="list">
                      {coming
                        .filter((t) => t.data.date === day)
                        .map((t) => (
                          <TrialRow key={t.id} t={t} today={today} />
                        ))}
                    </ul>
                  </section>
                ))}
              </div>
            ) : (
              <Empty icon="spark" title="No free trials booked" action={can("trials", "edit") ? <Button icon="plus" onClick={onBook}>Book a free trial</Button> : undefined}>
                <p>Trials booked on WhatsApp or the website land here on their own; book walk-ins and callers at the desk.</p>
              </Empty>
            )}
          </Card>
          <Card title="To follow up" sub="Trials that have happened: mark who came, then join them or note that they didn't join.">
            {follow.length ? (
              <ul className="list">
                {follow.map((t) => (
                  <TrialRow key={t.id} t={t} today={today} />
                ))}
              </ul>
            ) : (
              <p className="muted dn-emptyline">Nothing to follow up. Trials that have happened show here until they join or say no.</p>
            )}
          </Card>
        </div>
        <div className="dn-col">
          <Card title="Where trials come from" sub={`Every trial booked in the last ${s.days} days, with how many joined.`}>
            <BarList items={s.by_source.map((x) => ({ label: labelOf("trial", "source", x.source) || "Not recorded", value: x.booked, detail: `${num(x.joined)} joined` }))} format={(v) => plural(v, "trial")} empty="No trials in the last 90 days." />
          </Card>
          <Card title="Joined or not" sub="Decided in the last two weeks.">
            {settled.length ? (
              <ul className="list">
                {settled.map((t) => (
                  <li key={t.id}>
                    <div className="list__main">
                      {t.data.student_id && t.data.status === "joined" ? (
                        <Link to={`/students/${t.data.student_id}`} className="list__title">
                          {t.learner}
                        </Link>
                      ) : (
                        <span className="list__title">{t.learner}</span>
                      )}
                      <span className="list__sub">{[t.data.batch_name, dayWord(t.data.date, today)].join(" · ")}</span>
                    </div>
                    <span className="list__end">
                      <Badge tone={TONE[t.data.status] ?? "neutral"}>{t.status_label}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted dn-emptyline">Nobody has joined or said no in the last two weeks.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function TrialRow({ t, today }: { t: Item; today: string }) {
  const can = useCan();
  const toast = useToast();
  const [joining, setJoining] = useState<Item | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const mark = useAction((status: string) => patch(`/r/trial/${t.id}`, { status }));
  const remove = useAction(() => del(`/r/trial/${t.id}`));
  const now = useLocalNow();
  const d = t.data;
  const edit = can("trials", "edit");
  // A trial can be marked once its class has started.
  const happened = d.date < today || (d.date === today && (d.time || "00:00") <= now.time);
  const set = async (status: string, words: string) => {
    try {
      await mark.mutateAsync(status);
      toast(words);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't save that.", "error");
    }
  };
  return (
    <li className="dn-wrapli dn-trial">
      <div className="list__main">
        <span className="list__title">
          {t.learner}
          {d.age !== null && <span className="muted">, {ageLabel(d.age).toLowerCase()}</span>}
        </span>
        <span className="list__sub">{[`${d.batch_name}, ${lower1(dayWord(d.date, today))}${d.time ? ` at ${formatTime(d.time)}` : ""}`, d.child_name ? `booked by ${d.name}` : "", d.phone ? phone(d.phone).replace(/ /g, "\u00a0") : "", labelOf("trial", "source", d.source)].filter(Boolean).join(" · ")}</span>
        {d.notes && <span className="list__sub">{d.notes}</span>}
      </div>
      <span className="list__end dn-trial__end">
        <Badge tone={TONE[d.status] ?? "neutral"}>{t.status_label}</Badge>
        {edit && d.status === "booked" && happened && (
          <>
            <Button size="small" busy={mark.isPending && mark.variables === "attended"} onClick={() => void set("attended", `Marked: ${t.learner} came`)}>
              Came
            </Button>
            <Button size="small" variant="quiet" busy={mark.isPending && mark.variables === "no_show"} onClick={() => void set("no_show", `Marked: ${t.learner} didn't come`)}>
              Didn't come
            </Button>
          </>
        )}
        {edit && d.status === "booked" && !happened && (
          <Button size="small" variant="quiet" onClick={() => setCancelling(true)}>
            Cancel the trial
          </Button>
        )}
        {edit && can("fees", "edit") && (d.status === "attended" || d.status === "no_show") && (
          <Button size="small" variant="primary" onClick={() => setJoining(t)}>
            Join
          </Button>
        )}
        {edit && (d.status === "attended" || d.status === "no_show") && (
          <Button size="small" variant="quiet" busy={mark.isPending && mark.variables === "not_joined"} onClick={() => void set("not_joined", `Marked: ${t.learner} didn't join`)}>
            Didn't join
          </Button>
        )}
      </span>
      <JoinDialog trial={joining} onClose={() => setJoining(null)} />
      <Confirm
        open={cancelling}
        onClose={() => setCancelling(false)}
        title={`Cancel ${t.learner}'s free trial?`}
        confirmLabel="Cancel the trial"
        danger
        busy={remove.isPending}
        onConfirm={async () => {
          try {
            await remove.mutateAsync(undefined);
            toast("Free trial cancelled. The place is free again.");
            setCancelling(false);
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't cancel it.", "error");
          }
        }}
      >
        <p>The place in {d.batch_name} {/^(Today|Tomorrow)$/.test(dayWord(d.date, today)) ? lower1(dayWord(d.date, today)) : `on ${dayWord(d.date, today)}`} is freed up. Nothing is sent: let {d.name.split(/\s+/)[0]} know yourself.</p>
      </Confirm>
    </li>
  );
}
