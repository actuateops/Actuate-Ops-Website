// Jewellery OS's customer page (/p/me/<token>), from the approved mock
// (os/mocks/app/jewellery-order.html): each order with its stages as a
// tracker, the CAD design to approve or ask changes on (POST /api/public/
// jewellery/approval/:token, the same API as the approval page), the
// payments with the rate rule and the PAN and cash rules, who's making it
// (names and roles only), repairs and savings plans when they have them,
// and their bills. Every figure is the API's; no costs or craftsmen's rates
// ever reach this page.

import { useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import type { MeJewellery, OrderView, PlanView, RepairView } from "../../../../shared/products/jewellery/site.ts";
import { post } from "../../../lib/api.ts";
import { meKey } from "../../../site/api.ts";
import { formError, type FormError } from "../../../site/cards/forms.tsx";
import { useMeData } from "../../../site/data.tsx";
import { Icon } from "../../../site/icons.tsx";
import { MeBillsWidget, MeContactWidget, MeLinkInfoWidget } from "../../../site/me/widgets.tsx";
import { Btn, cx, Field, KV, People, Progress, Tag, Widget } from "../../../site/kit.tsx";
import type { MeData, MeParts } from "../../../site/registry.ts";
import { CopyCode, hallmarkLine, jOf, Rule, Slip } from "./parts.tsx";
import { MeShopOrders } from "./shop/me.tsx";

const pageOf = (x: MeData) => x.page as unknown as MeJewellery;
const firstWord = (s: string) => s.split(/\s+/)[0] ?? s;

// ---------- Approving the design ----------

/**
 * Approve the design (with their name, as the approval page asks) or ask
 * for changes (with a note). The page reloads its order afterwards.
 */
export function ApproveForm({ token, version, decision, onCancel }: { token: string; version: number; decision: "approve" | "changes"; onCancel?: () => void }) {
  const qc = useQueryClient();
  const me = useMeData();
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  if (done)
    return (
      <p className="approved" role="status">
        <Icon name="check" />
        <span>{done}</span>
      </p>
    );
  const fieldError = error && (error.field === "name" || error.field === "note") ? error.text : null;
  return (
    <form
      className="approve-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError(null);
        try {
          const res = await post<{ ok: true; state: string; reply: string }>(`/public/jewellery/approval/${encodeURIComponent(token)}`, decision === "approve" ? { decision, version, name: name.trim() } : { decision, version, note: note.trim() });
          setDone(res.reply);
          if (me) void qc.invalidateQueries({ queryKey: meKey(me.token) });
        } catch (err) {
          setError(formError(err));
        } finally {
          setSending(false);
        }
      }}
    >
      {decision === "approve" ? (
        <Field label="Your full name, to approve" error={fieldError} hint="Your approval is recorded with your name and today's date. The casting starts after it.">
          {(id, d) => <input className="input" id={id} autoComplete="name" required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(fieldError) || undefined} aria-describedby={d} />}
        </Field>
      ) : (
        <Field label="What would you like changed?" error={fieldError} hint="The designer sends a new version here and on WhatsApp before anything is made.">
          {(id, d) => <textarea className="input" id={id} rows={3} required maxLength={1500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="A little lighter, and longer drops on the jhumkas" aria-invalid={Boolean(fieldError) || undefined} aria-describedby={d} />}
        </Field>
      )}
      {error && !fieldError && (
        <p className="form__err" role="alert">
          {error.text}
        </p>
      )}
      <div className="approve-form__acts">
        <Btn type="submit" variant="primary" busy={sending} icon={decision === "approve" ? "check" : "edit"}>
          {decision === "approve" ? "Approve the design" : "Send my changes"}
        </Btn>
        {onCancel && (
          <Btn variant="quiet" onClick={onCancel}>
            Not now
          </Btn>
        )}
      </div>
    </form>
  );
}

// ---------- One order ----------

/** The order's stages, brief to ready: dates done, the stage now, what's next. */
function Track({ o, phone }: { o: OrderView; phone: boolean }) {
  const waiting = o.design?.approval === "waiting" && o.design.token;
  return (
    <Widget
      id={`order-${o.id}`}
      hue="a"
      icon="gem"
      span={12}
      className="track-card"
      title={`Your ${o.title.charAt(0).toLowerCase()}${o.title.slice(1)}`}
      meta={
        <span className="track-card__meta">
          Order <CopyCode code={o.number} what="order number" />
          <span aria-hidden="true">·</span> ready by {o.due_label}
        </span>
      }
      desc={o.about}
      foot={
        phone && waiting ? (
          <Btn variant="primary" size="sm" href={`#design-${o.id}`} iconEnd="arrow">
            See the design to approve
          </Btn>
        ) : undefined
      }
    >
      <ol className="track" aria-label={`Stages, ${o.done} of ${o.total} done`} style={{ ["--n" as string]: String(o.stages.length) }}>
        {o.stages.map((s, i) => (
          <li key={s.key} className={cx("track__step", s.state === "done" && "is-done", s.state === "now" && "is-now", i === o.stages.length - 1 && "is-end")} aria-current={s.state === "now" ? "step" : undefined}>
            <span className="track__mark" aria-hidden="true">
              {s.state === "done" ? <Icon name="check" /> : i + 1}
            </span>
            <span className="track__name">{s.label}</span>
            {s.date_label && <span className="track__d">{s.date_label}</span>}
            <span className="sr-only">{s.state === "done" ? ", done" : s.state === "now" ? ", the stage now" : ", still to come"}</span>
          </li>
        ))}
      </ol>
      {o.next_step && o.design?.approval !== "waiting" && <p className="track__next">{o.next_step}</p>}
    </Widget>
  );
}

/** The CAD design: its views, details and the approval. */
function Design({ o }: { o: OrderView }) {
  const d = o.design!;
  const [open, setOpen] = useState<"approve" | "changes" | null>(null);
  const stones = o.money.lines.find((l) => l.key === "stones");
  const specs: [string, string][] = [...d.parts.map((p) => [p.label, p.weight_label] as [string, string]), ["Gold", `${o.purity_label}, hallmarked`], ...(stones ? [["Stones", stones.label.replace(/^Stones,\s*/, "")] as [string, string]] : [])];
  const images = d.files.filter((f) => f.type.startsWith("image/"));
  const waiting = d.approval === "waiting" && d.token;
  return (
    <Widget id={`design-${o.id}`} span={7} className="cad-card" icon="cube" title="CAD design" meta={`Version ${d.version}, from ${firstWord(d.by)}, ${d.date_label}`}>
      {images.length > 0 ? (
        <div className={cx("cad cad--files", images.length > 1 && "cad--two")}>
          {images.slice(0, 2).map((f, i) => (
            <a key={f.id} href={f.url} target="_blank" rel="noopener" className="cad__view" aria-label={`Open view ${i + 1} of the design, full size`}>
              <img src={f.url} alt={`${o.title}, version ${d.version}, view ${i + 1}`} loading="lazy" />
            </a>
          ))}
        </div>
      ) : (
        <p className="cad__none">{d.note}</p>
      )}
      {images.length > 0 && d.note && <p className="cad__note">{d.note}</p>}
      <ul className="cad__specs" style={{ ["--n" as string]: String(Math.min(4, specs.length)) }}>
        {specs.map(([k, v]) => (
          <li key={k}>
            <span className="mono">{k}</span>
            <b>{v}</b>
          </li>
        ))}
      </ul>
      {waiting ? (
        <div className="cad__acts">
          <Btn variant="primary" icon="check" onClick={() => setOpen("approve")} aria-describedby={`next-${o.id}`}>
            Approve the design
          </Btn>
          <Btn icon="edit" onClick={() => setOpen("changes")}>
            Ask for changes
          </Btn>
          <p className="w__fine" id={`next-${o.id}`}>
            {o.next_step}
          </p>
          {open && <ApproveForm key={open} token={d.token!} version={d.version} decision={open} onCancel={() => setOpen(null)} />}
          {d.link && (
            <p className="w__fine">
              <a href={d.link} target="_blank" rel="noopener">
                Open the design on its own page
              </a>{" "}
              to see it larger or share it with family.
            </p>
          )}
        </div>
      ) : d.approval === "approved" ? (
        <p className="cad__acts is-approved">
          <Icon name="check" />
          {d.approved_label || d.approval_label}
        </p>
      ) : (
        <div className="cad__acts">
          <Tag tone="warn">{d.approval_label}</Tag>
          {d.change_note && <p className="w__fine">You asked: “{d.change_note}”</p>}
        </div>
      )}
    </Widget>
  );
}

/** Payments: the advance, the balance, how the final bill is worked out, and the rules on large bills. */
function Payments({ o, p, wide }: { o: OrderView; p: MeJewellery; wide?: boolean }) {
  const mo = o.money;
  const adv = mo.advance;
  const advPaid = adv.paid.amount > 0;
  return (
    <Widget id={`payments-${o.id}`} hue="d" icon="wallet" span={wide ? 6 : 5} title="Payments" meta={mo.rate.locked ? "Your rate is locked" : "At today's rate"}>
      <ul className="bills">
        <li className="bill inner">
          <div className="bill__what">
            <p className="bill__name">Advance</p>
            <p className="bill__sub">{advPaid ? [adv.date_label, adv.mode_label].filter(Boolean).join(", ") : `${adv.asked.label} to start the work`}</p>
          </div>
          <Tag tone={advPaid ? "ok" : "warn"}>{advPaid ? "Paid" : "Due"}</Tag>
          <span className="bill__amt">{advPaid ? adv.paid.label : adv.asked.label}</span>
        </li>
        <li className="bill inner">
          <div className="bill__what">
            <p className="bill__name">Balance, when you collect</p>
            <p className="bill__sub">
              {o.due_label}. {mo.rate.locked ? "At your locked rate" : "About, at today's rate"}
            </p>
          </div>
          <Tag tone="warn">Due</Tag>
          <span className="bill__amt">{mo.balance.label}</span>
        </li>
      </ul>
      <Rule icon="scale">
        <b>The rate rule.</b> {mo.rate.text}
      </Rule>
      <Rule icon="shield">
        {p.pan_on_file ? "Your PAN is on file. " : ""}
        {mo.rules_note}
      </Rule>
      <details className="more">
        <summary>
          The full estimate<span className="more__k">{mo.estimate.label} in all</span>
        </summary>
        <Slip lines={mo.lines} gst={mo.gst} total={mo.estimate.label} totalLabel="Estimate" basis />
        <p className="calc__fine">{mo.note}</p>
      </details>
    </Widget>
  );
}

/** Who's making it: names and roles only, and how to check the hallmark. */
function Team({ o, x }: { o: OrderView; x: MeData }) {
  const j = jOf(x);
  return (
    <Widget id="team" hue="b" icon="users" span={5} title="Who's making it">
      <People items={o.team.map((t, i) => ({ key: t.name, name: t.name, role: `${t.title}: ${t.about.charAt(0).toLowerCase()}${t.about.slice(1)}`, tone: (["b", "c", "d"] as const)[i % 3] }))} lined />
      {j && (
        <p className="huid">
          <Icon name="shield" />
          <span>{hallmarkLine(j)}</span>
        </p>
      )}
    </Widget>
  );
}

// ---------- Repairs and savings plans ----------

export function RepairList({ items }: { items: RepairView[] }) {
  return (
    <ul className="j-list">
      {items.map((r) => (
        <li key={r.id} className="j-item inner">
          <div className="j-item__head">
            <p className="j-item__name">{r.item}</p>
            <Tag tone={r.status === "ready" ? "ok" : undefined}>{r.status_label}</Tag>
          </div>
          <p className="j-item__sub">
            <CopyCode code={r.number} what="repair number" />
            {r.work_label && <span>{r.work_label}</span>}
          </p>
          <KV
            items={(
              [
                ["Received", r.received_label],
                ["Ready by", r.ready_by_label],
                ["Quote", r.quote?.label ?? ""],
                ["Weight in", r.weight_in_label],
                ["Weight out", r.weight_out_label],
              ] as [string, string][]
            ).filter(([, v]) => v)}
          />
        </li>
      ))}
    </ul>
  );
}

export function PlanList({ plans }: { plans: PlanView[] }) {
  return (
    <ul className="j-list">
      {plans.map((pl) => (
        <li key={pl.id} className="j-item inner">
          <div className="j-item__head">
            <p className="j-item__name">{pl.scheme}</p>
            <Tag tone={pl.status === "matured" || pl.status === "complete" ? "ok" : undefined}>{pl.status_label}</Tag>
          </div>
          <p className="j-item__sub">
            <CopyCode code={pl.number} what="plan number" />
            <span>{pl.monthly.label} a month</span>
          </p>
          <p className="progress-k">
            <span>
              {pl.paid_count} of {pl.months} paid
            </span>
            <span>{pl.paid.label}</span>
          </p>
          <Progress value={pl.months ? pl.paid_count / pl.months : 0} />
          <KV
            items={[
              ["Bonus from the studio", pl.bonus.label],
              ["Worth at the end", pl.worth.label],
              ["Ends", pl.maturity_label],
              ...(pl.next ? ([["Next instalment", `${pl.next.amount.label}, ${pl.next.due_label}`]] as [string, string][]) : []),
            ]}
          />
        </li>
      ))}
    </ul>
  );
}

// ---------- The page ----------

const Bills = MeBillsWidget({ span: 6 });
const LinkInfo = MeLinkInfoWidget({ span: 6 });
const Contact = MeContactWidget({ span: 6 });

function Body(x: MeData) {
  const p = pageOf(x);
  const j = jOf(x);
  return (
    <div className="grid grid--flow grid--jme">
      {p.orders.map((o, i) => (
        <Fragment key={o.id}>
          <Track o={o} phone={x.phone} />
          {o.design ? (
            <>
              <Design o={o} />
              <div className="order-side">
                <Payments o={o} p={p} />
                {i === 0 && o.team.length > 0 && <Team o={o} x={x} />}
              </div>
            </>
          ) : (
            <>
              <Payments o={o} p={p} wide />
              {i === 0 && o.team.length > 0 && (
                <div className="order-side order-side--half">
                  <Team o={o} x={x} />
                </div>
              )}
            </>
          )}
        </Fragment>
      ))}
      {!p.orders.length && (
        <Widget
          id="no-order"
          hue="a"
          icon="gem"
          span={6}
          title="No orders in progress"
          desc={j ? `Custom pieces usually take ${j.durations.orders} from the brief. Start with a photo or a few words.` : "Start with a photo or a few words."}
          foot={
            <Btn variant="primary" size="sm" to={x.href("design")} iconEnd="arrow">
              Design with us
            </Btn>
          }
        />
      )}
      {p.repairs.length > 0 && (
        <Widget id="repairs" hue="c" icon="sliders" span={6} title="Repairs" meta={`${p.repairs.length} with us`}>
          <RepairList items={p.repairs} />
        </Widget>
      )}
      {p.plans.length > 0 && (
        <Widget id="plans" hue="e" icon="wallet" span={6} title="Savings plans">
          <PlanList plans={p.plans} />
        </Widget>
      )}
      <MeShopOrders {...x} />
      <Bills {...x} />
      <Contact {...x} />
      <LinkInfo {...x} />
    </div>
  );
}

export const jewelleryMe: MeParts = {
  body: Body,
  about: ["Your orders and the stage each has reached", "Your design, to approve or ask for changes", "Payments, the rate rule and your bills", "Repairs and savings plans"],
  assistant: (x) => {
    const p = pageOf(x);
    const o = p.orders[0];
    return {
      sub: "Answers from your own orders and bills",
      hello: o
        ? [`Hello ${p.first_name}. Your ${o.title.toLowerCase()} is ${o.done} of ${o.total} stages along, ready by ${o.due_label}.${o.design?.approval === "waiting" ? " Its design is waiting for your approval." : ""}`, "Ask me anything about it, or about your payments. I'll put you through to the studio whenever you like."]
        : [`Hello ${p.first_name}. Ask me about your repairs, plans or bills.`],
    };
  },
};
