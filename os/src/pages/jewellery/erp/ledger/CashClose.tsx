// The cash close tab: for a day and store, the cash the records say came in
// and went out, the opening (yesterday's count), the team's count and the
// difference, saved as the day's close. Below, the last 30 days' closes.
import { useEffect, useId, useState } from "react";
import { Link } from "react-router";
import { money, plural } from "../../../../../shared/format.ts";
import { CASH_ALERT } from "../../../../../shared/products/jewellery/ledger.ts";
import { useBoot } from "../../../../app/boot.tsx";
import { linkTo } from "../../../../app/links.ts";
import { post, qs } from "../../../../lib/api.ts";
import { useAction, useApi } from "../../../../lib/data.ts";
import { Field, MoneyInput, Select } from "../../../../components/fields.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, KeyValues, Loading, More, Note, Stat, StatGrid, Table, Toolbar, type Column } from "../../../../components/ui.tsx";
import { useStorePick, useStores } from "../branches/storeKit.tsx";
import { TabIntro } from "./Accounts.tsx";
import type { CloseData, CloseRow } from "./types.ts";

const diffWords = (d: number) => (d === 0 ? "Matches" : d < 0 ? `${money(-d)} short` : `${money(d)} over`);
const diffTone = (d: number) => (d === 0 ? "good" : Math.abs(d) > CASH_ALERT ? "bad" : "warn");

export function CashCloseTab() {
  const boot = useBoot();
  const id = useId();
  const [date, setDate] = useState(boot.today);
  const stores = useStores();
  const [picked] = useStorePick(stores);
  const [store, setStore] = useState("");
  const chosen = stores.on ? store || picked || stores.main?.id || "" : "";
  const q = useApi<CloseData>(`/jewellery/ledger/close${qs({ date, store: chosen })}`, { placeholderData: (prev) => prev });
  return (
    <div className="jw-stack">
      <TabIntro>At closing, count the cash in the drawer and enter it. The cash expected is worked out from the day's records; a difference of more than ₹500 goes to Needs a person.</TabIntro>
      <Toolbar>
        <label htmlFor={`${id}-d`} className="lg-range__field">
          <span className="lg-range__label">Day</span>
          <input id={`${id}-d`} type="date" value={date} max={boot.today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        {stores.on && (
          <label className="lg-range__field jw-filter">
            <span className="lg-range__label">Store</span>
            <Select id={`${id}-s`} value={chosen} options={stores.stores.map((s) => ({ value: s.id, label: s.name }))} onChange={setStore} placeholder="Choose the store" />
          </label>
        )}
      </Toolbar>
      {q.isLoading ? <Loading /> : q.error || !q.data ? <ErrorNote error={q.error} retry={() => void q.refetch()} /> : <Body d={q.data} key={`${q.data.date}-${q.data.store}`} />}
    </div>
  );
}

function Body({ d }: { d: CloseData }) {
  return (
    <>
      <div className="grid-2 jw-even">
        {d.close ? <Closed c={d.close} d={d} /> : d.can_close ? <CloseForm d={d} /> : <Card title={`${d.date_label} isn't closed yet`}><p className="muted">The owner or accounts closes the day.</p></Card>}
        <DayCash d={d} />
      </div>
      <Recent d={d} />
    </>
  );
}

function CloseForm({ d }: { d: CloseData }) {
  const id = useId();
  const toast = useToast();
  const [opening, setOpening] = useState<number | null>(d.suggested_opening);
  const [other, setOther] = useState<number | null>(null);
  const [counted, setCounted] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setOpening(d.suggested_opening), [d.suggested_opening]);
  const expected = (opening ?? 0) + d.cash_in - d.paid_out_recorded - (other ?? 0);
  const diff = counted === null ? null : counted - expected;
  const big = diff !== null && Math.abs(diff) > CASH_ALERT;
  const close = useAction(() => post(`/jewellery/ledger/close`, { date: d.date, store: d.store || undefined, opening, paid_out_other: other ?? 0, counted, note }));
  return (
    <Card title={`Close ${d.date_label}${d.store_name ? ` at ${d.store_name}` : ""}`} sub="Count the notes and coins in the drawer, then enter the total.">
      <form
        className="jw-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (counted === null) return setError("Enter the cash you counted.");
          try {
            await close.mutateAsync(undefined);
            toast(`${d.date_label} closed: ${diffWords(diff ?? 0).toLowerCase()}`);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't close the day.");
          }
        }}
      >
        <div className="form-grid">
          <Field label="Cash counted" id={`${id}-c`} required>
            <MoneyInput id={`${id}-c`} value={counted} onChange={setCounted} invalid={!!error && counted === null} />
          </Field>
          <Field label="Cash at the start" id={`${id}-o`} hint={d.suggested_from ? `The count when ${d.suggested_from.date_label} was closed.` : "No earlier close: enter the float the day started with."}>
            <MoneyInput id={`${id}-o`} value={opening} onChange={setOpening} />
          </Field>
          <Field label="Other cash paid out" id={`${id}-x`} hint="Anything paid from the drawer that isn't recorded: tea, courier, petty cash.">
            <MoneyInput id={`${id}-x`} value={other} onChange={setOther} />
          </Field>
          <Field label={big ? "What you know about the difference" : "Note (optional)"} id={`${id}-n`} required={big} wide>
            <textarea id={`${id}-n`} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder={big ? "Counted twice; checking the afternoon's cash bills" : ""} />
          </Field>
        </div>
        <dl className="lg-sum" aria-live="polite">
          <div>
            <dt>Cash expected</dt>
            <dd className="num">{money(expected)}</dd>
          </div>
          <div>
            <dt>Difference</dt>
            <dd>{diff === null ? <span className="muted">Enter the count</span> : <Badge tone={diffTone(diff)}>{diffWords(diff)}</Badge>}</dd>
          </div>
        </dl>
        {big && <Note tone="warn">More than ₹500 out: add a note, and closing puts it in Needs a person for the owner to look at.</Note>}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="jw-actions">
          <Button type="submit" variant="primary" icon="check" busy={close.isPending}>
            Close the day
          </Button>
        </div>
      </form>
    </Card>
  );
}

function Closed({ c, d }: { c: CloseRow; d: CloseData }) {
  return (
    <Card title={`${d.date_label} is closed${c.store_name ? ` at ${c.store_name}` : ""}`} sub={`Closed by ${c.closed_by || "the team"}. A day is closed once; its figures stay as they were counted.`} actions={<Badge tone={diffTone(c.difference)}>{diffWords(c.difference)}</Badge>}>
      <KeyValues
        items={[
          ["Cash at the start", money(c.opening)],
          ["Cash taken", money(c.cash_in)],
          ["Cash paid out", money(c.cash_out)],
          ["Cash expected", money(c.expected)],
          ["Cash counted", money(c.counted)],
          ["Note", c.note],
        ]}
      />
    </Card>
  );
}

/** What the records say for the day: cash in and out, line by line, and the takings by way of paying. */
function DayCash({ d }: { d: CloseData }) {
  const ins = d.cash_lines.filter((e) => e.dir === "in");
  const outs = d.cash_lines.filter((e) => e.dir === "out");
  return (
    <Card title="The day's cash, from the records" sub="Cash payments on bills, plan instalments in cash, and cash paid to suppliers.">
      <KeyValues
        items={[
          ["Cash taken", ins.length ? `${money(d.cash_in)} on ${plural(ins.length, "payment")}` : "None"],
          ["Cash paid out", outs.length ? `${money(d.paid_out_recorded)} on ${plural(outs.length, "payment")}` : "None"],
        ]}
      />
      {d.takings.length > 0 ? (
        <>
          <p className="lg-sub">Everything taken that day, by way of paying</p>
          <ul className="lg-modes">
            {d.takings.map((t) => (
              <li key={t.mode}>
                <span>{t.label}</span>
                <strong className="num">{money(t.amount)}</strong>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="muted">Nothing was taken on this day.</p>
      )}
      {d.cash_lines.length > 0 && (
        <More label="The cash payments">
          <ul className="lg-lines">
            {d.cash_lines.map((e) => {
              const href = linkTo(e.entity, e.entity_id, { parent_id: e.parent_id ?? null });
              return (
                <li key={e.id}>
                  <span>
                    {href ? <Link to={href}>{e.party || e.ref}</Link> : e.party || e.ref}
                    <span className="muted small"> {e.ref}</span>
                  </span>
                  <strong className="num">
                    {e.dir === "out" ? "−" : ""}
                    {money(e.amount)}
                  </strong>
                </li>
              );
            })}
          </ul>
        </More>
      )}
    </Card>
  );
}

function Recent({ d }: { d: CloseData }) {
  const s = d.recent_stats;
  const columns: Column<CloseRow>[] = [
    { key: "date", label: "Day", render: (c) => <span className="nowrap">{c.date_label}</span> },
    { key: "opening", label: "At the start", align: "end", wide: true, render: (c) => <span className="num">{money(c.opening)}</span> },
    { key: "in", label: "Taken", align: "end", wide: true, render: (c) => <span className="num">{money(c.cash_in)}</span> },
    { key: "out", label: "Paid out", align: "end", wide: true, render: (c) => <span className="num">{money(c.cash_out)}</span> },
    { key: "expected", label: "Expected", align: "end", render: (c) => <span className="num">{money(c.expected)}</span> },
    { key: "counted", label: "Counted", align: "end", render: (c) => <span className="num">{money(c.counted)}</span> },
    { key: "diff", label: "Difference", render: (c) => <Badge tone={diffTone(c.difference)}>{diffWords(c.difference)}</Badge> },
    { key: "by", label: "Closed by", wide: true, render: (c) => <span title={c.note || undefined}>{c.closed_by || "–"}</span> },
  ];
  return (
    <>
      <StatGrid count={3}>
        <Stat label="Days closed" value={`${s.days} of the last 30`} detail={d.store_name ? `At ${d.store_name}` : "Days the shop was shut aren't closed"} />
        <Stat label="More than ₹500 out" value={plural(s.alerts, "day")} tone={s.alerts ? "warn" : undefined} detail={s.alerts ? "Each went to Needs a person" : "None in the last 30 days"} />
        <Stat label="Differences, added up" value={diffWords(s.net)} detail="Short and over days together" />
      </StatGrid>
      <Card title="The last 30 days" sub={d.store_name ? `Closes at ${d.store_name}, newest first. Open a day with the date picker above.` : "Closes, newest first. Open a day with the date picker above."} pad={false} className="jw-tablecard">
        <div className="jw-dense">
          <Table
            rows={d.recent}
            columns={columns}
            caption="The last 30 days' closes"
            empty={
              <Empty icon="checklist" title="No days closed yet">
                <p>Close today when the shop shuts: count the drawer and enter the total above.</p>
              </Empty>
            }
          />
        </div>
      </Card>
    </>
  );
}
