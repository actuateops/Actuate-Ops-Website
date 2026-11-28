// One proposal. While it's a draft or sent it's an editor: what's included,
// in sections, picked from the price list or typed in, with the totals and
// your margin beside it. Customers see prices only. Once accepted it's
// read-only, with who accepted and a way to the event.

import { useEffect, useId, useMemo, useState } from "react";
import { useBlocker, useNavigate, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { EVENT_TYPES, proposalTotals } from "../../../shared/entities.ts";
import { formatDate } from "../../../shared/dates.ts";
import { money, num } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useApi, useList, useSaveRec } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, MoneyInput, Select } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, ButtonLink, Card, CopyButton, Empty, ErrorNote, Explained, KeyValues, Loading, More, Note, PageHead, SearchBox, Status } from "../../components/ui.tsx";
import { atWords, Confirm, LinkBtn, NumberInput, pct, sectionLabel, shortDate, statusesOf, typeLabel, type Pkg, type Prop, type PropItem } from "./common.tsx";
import "./events.css";

interface Totals {
  subtotal: number;
  discount: number;
  taxable: number;
  tax: number;
  total: number;
  cost: number;
  margin: number;
}

interface View {
  proposal: Rec<Prop>;
  totals: Totals;
  link: string | null;
}

interface Draft {
  title: string;
  customer_name: string;
  event_type: string;
  date: string;
  guests: number | null;
  items: PropItem[];
  discount: number | null;
  tax: number | null;
  terms: string;
  valid_until: string;
}

const toDraft = (d: Prop): Draft => ({
  title: d.title ?? "",
  customer_name: d.customer_name ?? "",
  event_type: d.event_type ?? "",
  date: d.date ?? "",
  guests: d.guests ?? null,
  items: (d.items ?? []).map((i) => ({ id: i.id, section: i.section ?? "", desc: i.desc ?? "", qty: i.qty ?? null, unit: i.unit ?? "", cost: i.cost ?? null, price: i.price ?? null })),
  discount: d.discount ?? null,
  tax: d.tax ?? null,
  terms: d.terms ?? "",
  valid_until: d.valid_until ?? "",
});

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const newId = () => Math.random().toString(36).slice(2, 12);
const amountOf = (i: PropItem) => Math.round((Number(i.qty) || 0) * (i.price || 0));
const totalsOf = (d: Draft) => proposalTotals(d as unknown as Record<string, unknown>);
const blank = (i: PropItem) => !i.desc.trim() && !i.price && !i.cost;

interface Group {
  key: string;
  section: string;
  items: PropItem[];
}

/** Rows grouped by section, in the order each section first appears. */
function groupsOf(items: PropItem[]): Group[] {
  const out: Group[] = [];
  for (const it of items) {
    const g = out.find((x) => x.section === it.section);
    if (g) g.items.push(it);
    else out.push({ key: it.id, section: it.section, items: [it] });
  }
  return out;
}

/** A row added to the end of its section (or a new section at the end). */
function insertInto(items: PropItem[], row: PropItem): PropItem[] {
  let at = -1;
  items.forEach((it, i) => {
    if (it.section === row.section) at = i;
  });
  if (at === -1) return [...items, row];
  return [...items.slice(0, at + 1), row, ...items.slice(at + 1)];
}

export function Proposal() {
  const { id = "" } = useParams();
  const q = useApi<View>(`/events/proposals/${id}`);
  const back = { to: "/proposals", label: "Proposals" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Proposal" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Proposal" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <ProposalPage key={id} view={q.data} />;
}

function ProposalPage({ view }: { view: View }) {
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const p = view.proposal;
  const status = p.data.status;
  const editable = can("proposals", "edit") && (status === "draft" || status === "sent");
  const base = useMemo(() => toDraft(p.data), [p]);
  const [draft, setDraft] = useState<Draft>(base);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [manual, setManual] = useState<{ link: string; why: string } | null>(null);
  const save = useSaveRec<Prop>("proposal");
  const send = useAction(() => post<{ ok: boolean; link: string; sent: boolean; conversation_id?: string }>(`/events/proposals/${p.id}/send`));
  const dirty = editable && !same(draft, base) && !(saved && same(draft, saved));

  // A change not yet saved: ask before leaving the page or closing the tab.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const setItems = (fn: (items: PropItem[]) => PropItem[]) => setDraft((d) => ({ ...d, items: fn(d.items) }));

  const doSave = async (quiet = false): Promise<boolean> => {
    setError(null);
    const items = groupsOf(draft.items.filter((i) => !blank(i))).flatMap((g) => g.items);
    const unnamed = items.find((i) => !i.desc.trim());
    if (unnamed) {
      setError(`A row${unnamed.section ? ` in ${unnamed.section}` : ""} has a price but no item name. Name it or remove the row.`);
      return false;
    }
    try {
      const r = await save.mutateAsync({ id: p.id, data: { ...draft, items } });
      const next = toDraft(r.data);
      setSaved(next);
      setDraft(next);
      if (!quiet) toast("Proposal saved");
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the proposal.");
      return false;
    }
  };

  const doSend = async () => {
    if (dirty && !(await doSave(true))) return;
    try {
      const r = await send.mutateAsync(undefined);
      if (r.sent && r.ok) toast(`Sent to ${draft.customer_name} on WhatsApp`, "info", r.conversation_id ? { label: "Open the chat", run: () => nav(`/messages/${r.conversation_id}`) } : undefined);
      else if (r.sent) setManual({ link: r.link, why: "WhatsApp couldn't deliver it just now. The proposal is marked sent; share the link another way, or try again later." });
      else setManual({ link: r.link, why: "There's no mobile number on the enquiry, so nothing went out on WhatsApp. The proposal is marked sent; share the link yourself." });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't send it.", "error");
    }
  };

  const t = editable ? totalsOf(draft) : view.totals;
  const shown = editable ? draft : toDraft(p.data);
  const expired = status === "sent" && !!p.data.valid_until && p.data.valid_until < boot.today;

  return (
    <>
      <PageHead
        back={{ to: "/proposals", label: "Proposals" }}
        title={shown.title || "Untitled proposal"}
        sub={
          <span className="ev-headsub">
            <Status options={statusesOf("proposal")} value={status} />
            <span>{[p.data.number, shown.customer_name ? `for ${shown.customer_name}` : "", shown.date ? shortDate(shown.date, boot.today, true) : ""].filter(Boolean).join(" · ")}</span>
          </span>
        }
        actions={
          editable ? (
            <>
              <Button variant="primary" busy={save.isPending} disabled={!dirty} onClick={() => void doSave()}>
                Save changes
              </Button>
              <Button icon="send" busy={send.isPending} onClick={() => void doSend()}>
                Send on WhatsApp
              </Button>
              <Button icon="check" onClick={() => setAccepting(true)}>
                Mark as accepted
              </Button>
            </>
          ) : status === "accepted" && p.data.event_id && can("events") ? (
            <ButtonLink to={`/events/${p.data.event_id}`} variant="primary" icon="arrowRight">
              Open the event
            </ButtonLink>
          ) : null
        }
      />
      <LinkStrip view={view} />
      {status === "accepted" && (
        <Note tone="good" icon="check">
          Accepted by {p.data.accepted_name || "the customer"}
          {p.data.accepted_at ? ` ${atWords(p.data.accepted_at, boot.tz, boot.today)}` : ""}. It can't be changed now: the event and its payment milestones are set from it.
        </Note>
      )}
      {status === "declined" && <Note tone="bad">Declined. Make a new proposal from the enquiry if they'd like another.</Note>}
      {expired && <Note tone="warn">This proposal expired on {formatDate(p.data.valid_until, { weekday: true })}, so the customer can't accept it online. Set a later date in Valid until and save it to reopen it.</Note>}
      {editable && (
        <p className="ev-unsaved" data-dirty={dirty || undefined} role="status">
          <span className="ev-unsaved__dot" aria-hidden="true" />
          {dirty ? "Unsaved changes. Sending it or marking it accepted saves them first." : status === "draft" ? "All changes saved." : "All changes saved. The customer's link shows this version."}
        </p>
      )}
      {error && (
        <div className="note" data-tone="bad" role="alert">
          <Icon name="alert" />
          <p>{error}</p>
        </div>
      )}
      <div className="grid-3 ev-prop">
        {editable ? <AboutEditor draft={draft} setDraft={setDraft} enquiryId={p.data.enquiry_id} /> : <AboutRead d={shown} p={p.data} />}
        <TotalsCard t={t} draft={shown} editable={editable} setDraft={setDraft} />
      </div>
      <Card
        title="What's included"
        sub={editable ? "Rows are grouped by section. Amount is the quantity times the price; your cost stays private." : "Grouped by section. The customer sees the same rows without your costs."}
        actions={
          editable &&
          shown.items.length > 0 && (
            <Button size="small" icon="plus" onClick={() => setPicking(true)}>
              Add from the price list
            </Button>
          )
        }
      >
        {editable ? <ItemsEditor items={draft.items} setItems={setItems} onPick={() => setPicking(true)} /> : <ItemsRead items={shown.items} />}
        {editable && shown.items.length > 0 && (
          <div className="ev-itembar">
            <span>
              Subtotal <strong>{money(t.subtotal)}</strong>
            </span>
            <span>
              Total with GST <strong>{money(t.total)}</strong>
            </span>
            <span>
              Your margin{" "}
              <strong className="ev-signed" data-neg={t.margin < 0 || undefined}>
                {money(t.margin)}
                {t.taxable ? ` (${pct(t.margin / t.taxable)})` : ""}
              </strong>
            </span>
          </div>
        )}
      </Card>
      {editable && (
        <PricePicker
          open={picking}
          onClose={() => setPicking(false)}
          guests={draft.guests}
          onAdd={(pkg) => {
            const perGuest = /^(plate|person|guest|kit|head|pax)$/i.test((pkg.data.unit ?? "").trim());
            const row: PropItem = { id: newId(), section: sectionLabel(pkg.data.section), desc: pkg.data.name, qty: perGuest && draft.guests ? draft.guests : 1, unit: pkg.data.unit ?? "", cost: pkg.data.cost ?? null, price: pkg.data.price };
            setItems((items) => insertInto(items, row));
          }}
        />
      )}
      <AcceptDialog open={accepting} onClose={() => setAccepting(false)} p={p} defaultName={draft.customer_name} beforeAccept={async () => !dirty || (await doSave(true))} />
      <Dialog open={!!manual} onClose={() => setManual(null)} title="Share the link yourself" description={manual?.why} size="small">
        {manual && (
          <div className="dialog__body">
            <div className="ev-linkbar ev-linkbar--boxed">
              <span className="ev-linkbar__url">{manual.link.replace(/^https?:\/\//, "")}</span>
              <CopyButton value={manual.link} label="Copy the customer link" />
            </div>
            <div className="dialog__actions">
              <LinkBtn to={manual.link} external icon="eye">
                Open the customer's view
              </LinkBtn>
              <Button variant="primary" onClick={() => setManual(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
      <Confirm open={blocker.state === "blocked"} onClose={() => blocker.reset?.()} title="Leave without saving?" confirmLabel="Leave without saving" danger onConfirm={() => blocker.proceed?.()}>
        <p>Your changes to this proposal haven't been saved. Stay to save them, or leave and lose them.</p>
      </Confirm>
    </>
  );
}

/** The customer's link, to copy or open (it exists once the proposal is sent). */
function LinkStrip({ view }: { view: View }) {
  const status = view.proposal.data.status;
  if (status === "draft")
    return (
      <Note tone="neutral" icon="eye">
        Only your team can see it while it's a draft. Send on WhatsApp shares it with the customer and makes their link.
      </Note>
    );
  if (!view.link) return <Note tone="warn">Public links are switched off on this install, so there's no customer link to share.</Note>;
  const link = view.link;
  return (
    <section className="card ev-linkcard" data-pad aria-label="Customer link">
      <Explained why={status === "accepted" ? "The customer can still open this link to see what they accepted. They see prices only." : "Share this link any other way you like: email, another number or a message. The customer sees prices only and can accept online."}>
        {(id) => (
          <div className="ev-linkbar">
            <span className="ev-linkbar__label">Customer link</span>
            <span className="ev-linkbar__url">{link.replace(/^https?:\/\//, "")}</span>
            <CopyButton value={link} label="Copy customer link" />
            <LinkBtn to={link} external size="small" icon="eye" describedBy={id}>
              Open the customer's view
            </LinkBtn>
          </div>
        )}
      </Explained>
    </section>
  );
}

function AboutEditor({ draft, setDraft, enquiryId }: { draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void; enquiryId: string }) {
  const id = useId();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  return (
    <Card title="About the event" actions={enquiryId && <ButtonLink to={`/enquiries/${enquiryId}`} size="small">Open the enquiry</ButtonLink>}>
      <div className="form-grid">
        <Field label="Title" id={`${id}-title`} required>
          <input id={`${id}-title`} value={draft.title} maxLength={200} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <Field label="For" id={`${id}-for`} required>
          <input id={`${id}-for`} value={draft.customer_name} maxLength={200} onChange={(e) => set("customer_name", e.target.value)} />
        </Field>
        <Field label="Event" id={`${id}-type`}>
          <Select id={`${id}-type`} value={draft.event_type} options={EVENT_TYPES} onChange={(v) => set("event_type", v)} />
        </Field>
        <Field label="Event date" id={`${id}-date`}>
          <input id={`${id}-date`} type="date" value={draft.date} onChange={(e) => set("date", e.target.value)} />
        </Field>
        <Field label="Guests" id={`${id}-guests`}>
          <NumberInput id={`${id}-guests`} value={draft.guests} onChange={(v) => set("guests", v)} />
        </Field>
        <Field label="Valid until" id={`${id}-valid`} hint="After this date the customer can't accept it online.">
          <input id={`${id}-valid`} type="date" value={draft.valid_until} onChange={(e) => set("valid_until", e.target.value)} aria-describedby={`${id}-valid-hint`} />
        </Field>
        <div className="field" data-wide>
          <More label={`More details (terms${draft.terms ? ", filled in" : ""})`}>
            <Field label="Terms" id={`${id}-terms`} hint="Payment milestones, what's held and for how long, cancellation. Shown at the end of the proposal." wide>
              <textarea id={`${id}-terms`} rows={5} value={draft.terms} maxLength={8000} onChange={(e) => set("terms", e.target.value)} aria-describedby={`${id}-terms-hint`} />
            </Field>
          </More>
        </div>
      </div>
    </Card>
  );
}

function AboutRead({ d, p }: { d: Draft; p: Prop }) {
  const boot = useBoot();
  return (
    <Card title="About the event" actions={p.enquiry_id && <ButtonLink to={`/enquiries/${p.enquiry_id}`} size="small">Open the enquiry</ButtonLink>}>
      <KeyValues
        items={[
          ["For", d.customer_name],
          ["Event", typeLabel(d.event_type)],
          ["Event date", d.date ? formatDate(d.date, { weekday: true }) : ""],
          ["Guests", d.guests ? num(d.guests) : ""],
          ["Valid until", d.valid_until ? shortDate(d.valid_until, boot.today) : ""],
          ["Terms", d.terms ? <span className="ev-pre">{d.terms}</span> : ""],
        ]}
      />
    </Card>
  );
}

function ItemsEditor({ items, setItems, onPick }: { items: PropItem[]; setItems: (fn: (items: PropItem[]) => PropItem[]) => void; onPick: () => void }) {
  const [focus, setFocus] = useState<string | null>(null);
  const groups = groupsOf(items);
  useEffect(() => {
    if (!focus) return;
    const el = document.getElementById(focus) as HTMLInputElement | null;
    el?.focus();
    el?.select?.();
    setFocus(null);
  }, [focus]);
  const change = (id: string, patch: Partial<PropItem>) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const rename = (from: string, to: string) => setItems((all) => all.map((i) => (i.section === from ? { ...i, section: to } : i)));
  const addRow = (section: string) => {
    const row: PropItem = { id: newId(), section, desc: "", qty: 1, unit: "", cost: null, price: null };
    setItems((all) => insertInto(all, row));
    setFocus(`desc-${row.id}`);
  };
  const addSection = () => {
    const taken = new Set(items.map((i) => i.section));
    let name = "New section";
    for (let n = 2; taken.has(name); n++) name = `New section ${n}`;
    const row: PropItem = { id: newId(), section: name, desc: "", qty: 1, unit: "", cost: null, price: null };
    setItems((all) => [...all, row]);
    setFocus(`sec-${row.id}`);
  };

  if (!items.length)
    return (
      <Empty icon="receipt" title="Nothing in it yet">
        <p>Pick items from your price list, or type rows in. Group them by section, like Venue, Catering and Decor.</p>
        <div className="ev-row ev-row--center">
          <Button variant="primary" icon="plus" onClick={onPick}>
            Add from the price list
          </Button>
          <Button icon="plus" onClick={addSection}>
            Type in a row
          </Button>
        </div>
      </Empty>
    );

  return (
    <div className="ev-items">
      <div className="ev-line ev-line--head" aria-hidden="true">
        <span>Item</span>
        <span>Qty</span>
        <span>Unit</span>
        <span>Our cost</span>
        <span>Price</span>
        <span className="ev-line__amount">Amount</span>
        <span />
      </div>
      {groups.map((g) => {
        const sub = g.items.reduce((s, i) => s + amountOf(i), 0);
        return (
          <section key={g.key} className="ev-section" aria-label={g.section || "Rows without a section"}>
            <div className="ev-section__head">
              <label className="sr-only" htmlFor={`sec-${g.key}`}>
                Section name
              </label>
              <input id={`sec-${g.key}`} className="ev-section__name" value={g.section} placeholder="Section name" maxLength={60} onChange={(e) => rename(g.section, e.target.value)} />
              <span className="ev-section__sum num" aria-label={`Section total ${money(sub)}`}>
                {money(sub)}
              </span>
            </div>
            {g.items.map((it) => (
              <Line key={it.id} it={it} onChange={(patch) => change(it.id, patch)} onRemove={() => setItems((all) => all.filter((i) => i.id !== it.id))} />
            ))}
            <Button size="small" variant="quiet" icon="plus" onClick={() => addRow(g.section)}>
              Add a row to {g.section || "this section"}
            </Button>
          </section>
        );
      })}
      <div className="ev-row">
        <Button icon="plus" onClick={onPick}>
          Add from the price list
        </Button>
        <Button variant="quiet" icon="plus" onClick={addSection}>
          Add a section
        </Button>
      </div>
    </div>
  );
}

function Line({ it, onChange, onRemove }: { it: PropItem; onChange: (patch: Partial<PropItem>) => void; onRemove: () => void }) {
  const id = it.id;
  return (
    <div className="ev-line" role="group" aria-label={it.desc || "New row"}>
      <span className="ev-line__cell ev-line__item">
        <label className="ev-line__label" htmlFor={`desc-${id}`}>
          Item
        </label>
        <input id={`desc-${id}`} value={it.desc} placeholder="What's included" maxLength={200} onChange={(e) => onChange({ desc: e.target.value })} />
      </span>
      <span className="ev-line__cell">
        <label className="ev-line__label" htmlFor={`qty-${id}`}>
          Qty
        </label>
        <NumberInput id={`qty-${id}`} value={it.qty} onChange={(v) => onChange({ qty: v })} />
      </span>
      <span className="ev-line__cell">
        <label className="ev-line__label" htmlFor={`unit-${id}`}>
          Unit
        </label>
        <input id={`unit-${id}`} value={it.unit} placeholder="lot" maxLength={20} onChange={(e) => onChange({ unit: e.target.value })} />
      </span>
      <span className="ev-line__cell">
        <label className="ev-line__label" htmlFor={`cost-${id}`}>
          Our cost
        </label>
        <MoneyInput id={`cost-${id}`} value={it.cost} onChange={(v) => onChange({ cost: v })} />
      </span>
      <span className="ev-line__cell">
        <label className="ev-line__label" htmlFor={`price-${id}`}>
          Price
        </label>
        <MoneyInput id={`price-${id}`} value={it.price} onChange={(v) => onChange({ price: v })} />
      </span>
      <span className="ev-line__amount num">
        <span className="ev-line__label" aria-hidden="true">
          Amount
        </span>
        {money(amountOf(it))}
      </span>
      <button type="button" className="items__remove ev-line__remove" aria-label={`Remove ${it.desc || "this row"}`} onClick={onRemove}>
        <Icon name="close" />
      </button>
    </div>
  );
}

function ItemsRead({ items }: { items: PropItem[] }) {
  if (!items.length) return <p className="muted">Nothing was included.</p>;
  return (
    <div className="table-wrap ev-readwrap">
      <table className="ev-readtable">
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col" data-align="end">
              Qty
            </th>
            <th scope="col" data-align="end">
              Our cost
            </th>
            <th scope="col" data-align="end">
              Price
            </th>
            <th scope="col" data-align="end">
              Amount
            </th>
          </tr>
        </thead>
        {groupsOf(items).map((g) => (
          <tbody key={g.key}>
            <tr className="ev-readtable__section">
              <th scope="rowgroup" colSpan={4}>
                {g.section || "Items"}
              </th>
              <td data-align="end" className="num">
                {money(g.items.reduce((s, i) => s + amountOf(i), 0))}
              </td>
            </tr>
            {g.items.map((i) => (
              <tr key={i.id}>
                <td>{i.desc}</td>
                <td data-align="end" className="num">
                  {num(i.qty ?? 0)}
                  {i.unit ? ` ${i.unit}` : ""}
                </td>
                <td data-align="end" className="num muted">
                  {i.cost === null ? "Not set" : money(i.cost)}
                </td>
                <td data-align="end" className="num">
                  {money(i.price ?? 0)}
                </td>
                <td data-align="end" className="num">
                  {money(amountOf(i))}
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function TotalsCard({ t, draft, editable, setDraft }: { t: Totals; draft: Draft; editable: boolean; setDraft: (fn: (d: Draft) => Draft) => void }) {
  const id = useId();
  const marginPct = t.taxable ? t.margin / t.taxable : null;
  const noCost = draft.items.filter((i) => (i.cost === null || i.cost === undefined) && (i.price ?? 0) > 0).length;
  return (
    <aside className="ev-totals-wrap" aria-label="Totals and margin">
      <Card title="Totals">
        <dl className="ev-totals">
          <div>
            <dt>Subtotal</dt>
            <dd className="num">{money(t.subtotal)}</dd>
          </div>
          <div>
            <dt>{editable ? <label htmlFor={`${id}-disc`}>Discount</label> : "Discount"}</dt>
            <dd className="num">{editable ? <MoneyInput id={`${id}-disc`} value={draft.discount} onChange={(v) => setDraft((d) => ({ ...d, discount: v }))} /> : t.discount ? `−${money(t.discount)}` : money(0)}</dd>
          </div>
          <div>
            <dt>Before GST</dt>
            <dd className="num">{money(t.taxable)}</dd>
          </div>
          <div>
            <dt>{editable ? <label htmlFor={`${id}-tax`}>GST rate</label> : "GST rate"}</dt>
            <dd className="num">
              {editable ? (
                <span className="suffix-input ev-taxinput">
                  <NumberInput id={`${id}-tax`} value={draft.tax} onChange={(v) => setDraft((d) => ({ ...d, tax: v }))} />
                  <span aria-hidden="true">%</span>
                </span>
              ) : (
                `${draft.tax ?? 0}%`
              )}
            </dd>
          </div>
          <div>
            <dt>GST</dt>
            <dd className="num">{money(t.tax)}</dd>
          </div>
          <div className="ev-totals__grand">
            <dt>Total</dt>
            <dd className="num">{money(t.total)}</dd>
          </div>
        </dl>
        <div className="ev-margin" data-tone={t.margin < 0 ? "bad" : "good"}>
          <p className="ev-label">Your margin</p>
          <p className="ev-margin__value num" data-tone={t.margin < 0 ? "bad" : "good"}>
            {money(t.margin)}
            {marginPct !== null && <span className="ev-margin__pct">{pct(marginPct)}</span>}
          </p>
          <p className="muted small">
            {money(t.taxable)} before GST, less {money(t.cost)} of your costs.
          </p>
          {noCost > 0 && (
            <p className="ev-warnline small">
              {noCost === 1 ? "1 row has" : `${num(noCost)} rows have`} no cost, so the real margin may be lower.
            </p>
          )}
        </div>
        <p className="ev-private">
          <Icon name="eye" />
          Customers see prices only, never your costs or margin.
        </p>
      </Card>
    </aside>
  );
}

function AcceptDialog({ open, onClose, p, defaultName, beforeAccept }: { open: boolean; onClose: () => void; p: Rec<Prop>; defaultName: string; beforeAccept: () => Promise<boolean> }) {
  const id = useId();
  const toast = useToast();
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState<string | null>(null);
  const accept = useAction((who: string) => post<Rec<Prop>>(`/events/proposals/${p.id}/accept`, { name: who }));
  useEffect(() => {
    if (open) {
      setName(defaultName);
      setError(null);
    }
  }, [open]); // eslint-disable-line
  const linked = !!(p.data.event_id || p.data.enquiry_id);
  return (
    <Dialog open={open} onClose={onClose} title="Mark as accepted" description="For when the customer agreed by phone, email or in person. Customers can also accept online from their link." size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!(await beforeAccept())) {
            setError("Save your changes first: fix the problem shown on the page.");
            return;
          }
          try {
            await accept.mutateAsync(name.trim());
            toast(linked ? "Accepted. The event is confirmed and draft invoices are ready in Money." : "Accepted");
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't mark it accepted.");
          }
        }}
      >
        <Field label="Who accepted it?" id={id} hint="Their name, as it should appear on the record.">
          <input id={id} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} aria-describedby={`${id}-hint`} />
        </Field>
        <p className="muted">{linked ? "This confirms the event (it's made now if there isn't one yet) and adds draft invoices for each payment milestone." : "It isn't linked to an enquiry or event, so no event or invoices are made."} After this the proposal can't be changed.</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={accept.isPending}>
            Mark as accepted
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function PricePicker({ open, onClose, onAdd, guests }: { open: boolean; onClose: () => void; onAdd: (p: Rec<Pkg>) => void; guests: number | null }) {
  const list = useList<Pkg>("package", { limit: 500 }, open);
  const [q, setQ] = useState("");
  const [added, setAdded] = useState<Record<string, number>>({});
  useEffect(() => {
    if (open) {
      setQ("");
      setAdded({});
    }
  }, [open]);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const items = (list.data?.items ?? []).filter((p) => !words.length || words.every((w) => `${p.data.name} ${sectionLabel(p.data.section)}`.toLowerCase().includes(w)));
  const order = ["venue", "catering", "decor", "photography", "entertainment", "logistics", "planning_fee", "other"];
  const sections = [...new Set(items.map((p) => p.data.section))].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  const count = Object.values(added).reduce((s, n) => s + n, 0);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add from the price list"
      description={guests ? `Per-plate and per-person items come in at ${num(guests)}, the guest count; everything else at one. Change any quantity in the proposal.` : "Each item comes in with a quantity of one. Change it in the proposal."}
      size="large"
    >
      <div className="dialog__body">
        <SearchBox value={q} onChange={setQ} placeholder="Find an item" label="Find an item on the price list" />
        {list.isLoading ? (
          <Loading />
        ) : list.error ? (
          <ErrorNote error={list.error} retry={() => void list.refetch()} />
        ) : !items.length ? (
          <Empty icon="receipt" title={words.length ? "Nothing matches" : "The price list is empty"}>
            <p>{words.length ? "Try another word." : "Add items in Proposals, on the Price list tab, or import them from Excel."}</p>
          </Empty>
        ) : (
          <div className="ev-picker">
            {sections.map((s) => (
              <section key={s} aria-label={sectionLabel(s)}>
                <h3 className="ev-label">{sectionLabel(s)}</h3>
                <ul className="ev-picker__list">
                  {items
                    .filter((p) => p.data.section === s)
                    .map((p) => (
                      <li key={p.id} className="ev-picker__item">
                        <div className="ev-picker__main">
                          <span className="ev-picker__name">{p.data.name}</span>
                          <span className="muted small">
                            {money(p.data.price)}
                            {p.data.unit ? ` a ${p.data.unit}` : ""}
                            {p.data.cost !== null && p.data.cost !== undefined ? ` · our cost ${money(p.data.cost)}` : ""}
                          </span>
                        </div>
                        <span className="ev-added">{added[p.id] ? `Added${added[p.id]! > 1 ? ` ×${added[p.id]}` : ""}` : ""}</span>
                        <Button
                          size="small"
                          icon="plus"
                          aria-label={`Add ${p.data.name}`}
                          onClick={() => {
                            onAdd(p);
                            setAdded((a) => ({ ...a, [p.id]: (a[p.id] ?? 0) + 1 }));
                          }}
                        >
                          Add
                        </Button>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        <div className="dialog__actions">
          <p className="muted ev-grow" aria-live="polite">
            {count ? `${num(count)} added to the proposal` : ""}
          </p>
          <Button variant="primary" onClick={onClose}>
            Back to the proposal
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
