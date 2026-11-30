// Today's rates: set each morning from the studio's board, for every
// purity it sells, with a check on any big move since the last rates (a
// slipped digit), and the last 30 days as a chart and a table. Prices,
// quotes, bills and old gold all use them.

import { useEffect, useId, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { formatDate } from "../../../shared/dates.ts";
import { money, moneyShort } from "../../../shared/format.ts";
import { PURITIES, purityLabel } from "../../../shared/products/jewellery/pricing.ts";
import { useBoot } from "../../app/boot.tsx";
import { ApiError, put } from "../../lib/api.ts";
import { useApi } from "../../lib/data.ts";
import { LineChart } from "../../components/Charts.tsx";
import { ConfirmDialog } from "../../components/Dialog.tsx";
import { Field, MoneyInput } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, ButtonLink, Card, Empty, ErrorNote, Explained, Loading, Note, PageHead, Table, type Column } from "../../components/ui.tsx";
import { dayLabel, RateBoard, timeOf, type RatesCard } from "./common.tsx";
import "./jewellery.css";

type Key = "k24" | "k22" | "k18" | "k14" | "silver" | "platinum";

export interface HistRow {
  id: string;
  date: string;
  k24: number | null;
  k22: number | null;
  k18: number | null;
  k14: number | null;
  silver: number | null;
  platinum: number | null;
  note: string;
  set_by: string;
  set_at: string;
}

export interface RatesData {
  today: string;
  set: boolean;
  card: RatesCard;
  history: HistRow[];
  purities: string[];
  can_set: boolean;
}

/** The order the chart and table show purities in: 22K first, as most pieces are. */
const SHOW_ORDER: Key[] = ["k22", "k24", "k18", "k14", "silver", "platinum"];

export function Rates() {
  const boot = useBoot();
  const q = useApi<RatesData>("/jewellery/rates?days=30");
  const head = (
    <PageHead
      title="Today's rates"
      sub="The studio's rates a gram, set each morning before the first customer. Prices in the catalogue, quotes, bills and old gold all use them."
      actions={
        <ButtonLink to="/calculator" icon="file" variant="primary">
          Price a piece
        </ButtonLink>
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
  const d = q.data;
  return (
    <>
      {head}
      {!d.set && (
        <Note tone="warn">
          Today's rates aren't set yet. {d.history.length ? `Until they are, prices use the rates of ${dayLabel(d.history[0]!.date, d.today)}.` : "Prices can't be worked out until the first rates are set."}
          {!d.can_set && " Ask the owner or accounts to set them."}
        </Note>
      )}
      <div className="grid-3 jw-rates">
        {d.can_set ? (
          <RatesForm data={d} />
        ) : (
          <Card title={d.set ? "Today's rates" : "The last rates set"} sub={d.card.note}>
            <RateBoard card={d.card} />
          </Card>
        )}
        <aside className="jw-stack" aria-label="Where the rates stand">
          <Card title={d.set ? `Set for ${dayLabel(d.today, d.today)}` : "Last set"} sub={d.card.note}>
            <RateBoard card={d.card} compact />
            {d.history[0] && (
              <p className="muted small jw-gap-top">
                {d.history[0].set_by ? `Set by ${d.history[0].set_by}` : "Set"}
                {d.history[0].set_at ? ` at ${timeOf(d.history[0].set_at, boot.tz)}` : ""}
                {d.history[0].date !== d.today ? ` on ${dayLabel(d.history[0].date, d.today)}` : " today"}.{d.history[0].note ? ` "${d.history[0].note}"` : ""}
              </p>
            )}
          </Card>
        </aside>
      </div>
      <History d={d} />
    </>
  );
}

/** Today's rates, typed from the board. Shown on Rates, and on Today until they're set. */
export function RatesForm({ data, compact }: { data: RatesData; compact?: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const id = useId();
  // In the board's order, finest first, as they're read off it.
  const keys = PURITIES.map((p) => p.key as Key).filter((k) => data.purities.includes(k));
  const todays = data.history.find((h) => h.date === data.today) ?? null;
  const before = data.history.find((h) => h.date < data.today) ?? null;
  const start = (row: HistRow | null) => Object.fromEntries(keys.map((k) => [k, row?.[k] ?? null])) as Record<Key, number | null>;
  const [v, setV] = useState<Record<Key, number | null>>(() => start(todays));
  const [note, setNote] = useState(todays?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; field: string | null } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  useEffect(() => {
    setV(start(todays));
    setNote(todays?.note ?? "");
  }, [todays?.id, todays?.set_at]); // eslint-disable-line react-hooks/exhaustive-deps

  const missing = keys.filter((k) => !v[k]);
  const order = (["k24", "k22", "k18", "k14"] as Key[]).filter((k) => keys.includes(k) && v[k]);
  const outOfOrder = order.find((k, i) => i > 0 && v[k]! >= v[order[i - 1]!]!);

  const send = async (sure: boolean) => {
    setError(null);
    setBusy(true);
    try {
      await put("/jewellery/rates", { ...Object.fromEntries(keys.map((k) => [k, v[k]])), note, confirm: sure });
      setConfirm(null);
      await qc.invalidateQueries({ queryKey: ["api"] });
      toast(todays ? "Today's rates changed. Prices, quotes and bills use the new figures." : "Today's rates are set. Prices, quotes and bills now use them.");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && !sure) setConfirm(err.message);
      else {
        setConfirm(null);
        setError({ text: err instanceof Error ? err.message : "Couldn't save the rates.", field: err instanceof ApiError ? err.field : null });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title={todays ? "Change today's rates" : "Set today's rates"}
      sub={todays ? `Already set for ${dayLabel(data.today, data.today)}. Change a figure only if the board changed during the day.` : `From this morning's board, in rupees a gram, for every metal the studio sells.`}
      actions={
        !todays &&
        before && (
          <Explained why={`Starts every box from ${dayLabel(before.date, data.today)}'s figures, so you only change what moved.`}>
            {(db) => (
              <Button size="small" variant="quiet" aria-describedby={db} onClick={() => setV(start(before))}>
                Fill in {dayLabel(before.date, data.today)}'s rates
              </Button>
            )}
          </Explained>
        )
      }
    >
      <form
        className="jw-rateform"
        data-compact={compact || undefined}
        onSubmit={(e) => {
          e.preventDefault();
          if (missing.length) return setError({ text: `Enter today's ${missing.map((k) => purityLabel(k)).join(", ")} rate${missing.length > 1 ? "s" : ""}.`, field: missing[0]! });
          if (outOfOrder) return setError({ text: `The ${purityLabel(outOfOrder)} rate should be below the ${purityLabel(order[order.indexOf(outOfOrder) - 1]!)} rate.`, field: outOfOrder });
          void send(false);
        }}
      >
        <div className="jw-rateform__grid">
          {keys.map((k) => {
            const was = before?.[k] ?? null;
            const now = v[k];
            const change = was && now ? now - was : null;
            const big = change !== null && was ? Math.abs(change) / was > 0.08 : false;
            const p = PURITIES.find((x) => x.key === k)!;
            return (
              <div key={k} className="field jw-rateform__field" data-error={error?.field === k || undefined}>
                <label htmlFor={`${id}-${k}`} className="field__label">
                  {p.metal === "gold" ? `${p.label} gold` : p.label}
                  <span className="muted small"> · {p.about}</span>
                </label>
                <MoneyInput id={`${id}-${k}`} value={now} onChange={(x) => setV((cur) => ({ ...cur, [k]: x }))} placeholder={was ? String(was / 100) : "0"} describedBy={`${id}-${k}-hint`} invalid={error?.field === k} />
                <p className="field__hint jw-rateform__move" id={`${id}-${k}-hint`} data-tone={big ? "warn" : change === null || change === 0 ? undefined : change > 0 ? "up" : "down"}>
                  {!was ? "A gram." : change === null ? `${dayLabel(before!.date, data.today)}: ${money(was)}` : change === 0 ? `Same as ${dayLabel(before!.date, data.today)}` : `${money(Math.abs(change))} ${change > 0 ? "up" : "down"} on ${dayLabel(before!.date, data.today)}${big ? `: a ${Math.round((Math.abs(change) / was) * 100)}% move, check it` : ""}`}
                </p>
              </div>
            );
          })}
        </div>
        <Field label="Note (optional)" id={`${id}-note`} hint="Anything the team should know, like the board you took them from.">
          <input id={`${id}-note`} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} aria-describedby={`${id}-note-hint`} />
        </Field>
        {error && (
          <p className="form-error" role="alert">
            {error.text}
          </p>
        )}
        <div className="jw-rateform__actions">
          <Button type="submit" variant="primary" icon="check" busy={busy && !confirm}>
            {todays ? "Save the changed rates" : "Save today's rates"}
          </Button>
          <p className="muted small">A move of more than 8% since the last rates asks you to check before it's saved.</p>
        </div>
      </form>
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title="Check these rates"
        body={
          <>
            <p>{confirm}</p>
            <p className="muted">If the board really moved this much, save them. If a digit slipped, go back and correct it.</p>
          </>
        }
        confirmLabel="The figures are right, save them"
        cancelLabel="Go back and correct them"
        busy={busy}
        onConfirm={() => void send(true)}
      />
    </Card>
  );
}

function History({ d }: { d: RatesData }) {
  const keys = SHOW_ORDER.filter((k) => d.purities.includes(k));
  const points = useMemo(() => [...d.history].reverse(), [d.history]);
  if (!d.history.length)
    return (
      <Card title="The last 30 days">
        <Empty icon="chart" title="No rates yet">
          <p>Once the studio sets its rates each morning, the last 30 days show here as a chart and a table.</p>
        </Empty>
      </Card>
    );
  const columns: Column<HistRow>[] = [
    { key: "date", label: "Day", render: (r) => <span className="nowrap">{dayLabel(r.date, d.today)}</span> },
    ...keys.map((k, i) => ({ key: k, label: purityLabel(k), align: "end" as const, wide: i > 2, render: (r: HistRow) => <span className="num">{r[k] ? money(r[k]) : "–"}</span> })),
    { key: "by", label: "Set by", wide: true, render: (r) => r.set_by || <span className="muted">–</span> },
  ];
  return (
    <>
      <Card>
        <LineChart<HistRow>
          title="The last 30 days"
          subtitle="Each purity's rate a gram, as the studio set it each day. Pick a metal to see how it moved."
          points={points}
          series={keys.map((k) => ({ key: k, label: purityLabel(k), value: (r: HistRow) => r[k] ?? null, cls: "line--brand" }))}
          views={keys.map((k) => ({ key: k, label: purityLabel(k), show: [k] }))}
          xLabel={(r) => formatDate(r.date, { noYear: true })}
          yFormat={(n) => moneyShort(n)}
          zeroLine="auto"
          readout={(r) => (
            <span>
              <strong>{dayLabel(r.date, d.today)}:</strong> {keys.map((k) => `${purityLabel(k)} ${r[k] ? money(r[k]) : "–"}`).join(" · ")}
            </span>
          )}
          tooltip={(r) => (
            <div className="jw-tip">
              <strong>{dayLabel(r.date, d.today)}</strong>
              {keys.map((k) => (
                <span key={k}>
                  {purityLabel(k)} <span className="num">{r[k] ? money(r[k]) : "–"}</span>
                </span>
              ))}
            </div>
          )}
          summary={`The studio's rates a gram for the last ${points.length} days it set them.`}
        />
      </Card>
      <Card title="Every day's rates" sub="Newest first. Rupees a gram." pad={false} className="jw-tablecard jw-dense">
        <Table rows={d.history} columns={columns} caption="Rates by day" />
      </Card>
    </>
  );
}
