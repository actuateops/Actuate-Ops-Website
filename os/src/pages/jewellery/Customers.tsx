// Customers and design enquiries. A customer's page has what the studio
// knows about them (ring size, PAN, what they like, their occasions) and
// everything of theirs the role may see: orders, repairs, plans, old gold,
// bills and consultations, with a way to send them the link to their own
// page on WhatsApp.

import { CustomerPointsCard } from "./erp/marketing/Points.tsx";
import type { CustomerPoints } from "./erp/marketing/types.ts";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money, phone } from "../../../shared/format.ts";
import { CATEGORIES, ENQUIRY_KINDS, ENQUIRY_STATUSES, OLD_GOLD_STATUSES, ORDER_STAGES, SOURCES } from "../../../shared/products/jewellery/entities.ts";
import { LANGUAGES } from "../../../shared/entities/common.ts";
import { entity } from "../../../shared/entities.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useApi, useRec, useSaveRec } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { EntityList } from "../../components/EntityList.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Tabs } from "../../components/Tabs.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, ButtonLink, Card, CopyButton, Empty, ErrorNote, Explained, KeyValues, Loading, Note, PageHead, Status, type Column } from "../../components/ui.tsx";
import { atLabel, Code, dayLabel, firstWord, g3, labelOf, pLabel, type Consult, type Cust, type Enquiry, type OldGold, type PlanView, type RepairView } from "./common.tsx";
import { BookDialog } from "./Consultations.tsx";
import { NewOrderDialog } from "./Orders.tsx";
import "./jewellery.css";

export function Customers() {
  const can = useCan();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "enquiries" ? "enquiries" : "customers";
  const openId = params.get("open");
  const [adding, setAdding] = useState(false);
  const [addingEnq, setAddingEnq] = useState(false);
  const columns: Column<Rec<Cust>>[] = [
    { key: "name", label: "Name", render: (r) => r.data.name },
    { key: "phone", label: "Mobile", render: (r) => (r.data.phone ? phone(r.data.phone) : <span className="muted">–</span>) },
    { key: "ring", label: "Ring size", wide: true, render: (r) => r.data.ring_size || <span className="muted">–</span> },
    { key: "pan", label: "PAN", wide: true, render: (r) => (r.data.pan ? <span className="num">{r.data.pan}</span> : r.data.form60 ? "Form 60" : <span className="muted">Not on file</span>) },
    { key: "source", label: "Came from", wide: true, render: (r) => labelOf(SOURCES, r.data.source) },
  ];
  const enqColumns: Column<Rec<Enquiry>>[] = [
    { key: "name", label: "Name", render: (r) => r.data.name },
    { key: "kind", label: "About", render: (r) => labelOf(ENQUIRY_KINDS, r.data.kind) },
    { key: "brief", label: "Brief", wide: true, render: (r) => <span className="jw-clamp">{r.data.brief || r.data.message}</span> },
    { key: "budget", label: "Budget", align: "end", wide: true, render: (r) => (r.data.budget ? <span className="num">{money(r.data.budget)}</span> : <span className="muted">–</span>) },
    { key: "source", label: "From", wide: true, render: (r) => labelOf(SOURCES, r.data.source) },
    { key: "status", label: "Status", render: (r) => <Status options={ENQUIRY_STATUSES} value={r.data.status} /> },
  ];
  return (
    <>
      <PageHead
        title="Customers"
        sub="Everyone the studio sells to, with their PAN, ring size, what they like and their occasions; and design enquiries from WhatsApp, the website and the counter."
        actions={
          can("customers", "edit") && (
            <>
              <Button icon="spark" onClick={() => setAddingEnq(true)}>
                New design enquiry
              </Button>
              <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
                Add a customer
              </Button>
            </>
          )
        }
      />
      <Tabs
        label="Customers and enquiries"
        value={tab}
        onChange={(v) => setParams(v === "enquiries" ? { tab: "enquiries" } : {}, { replace: true })}
        tabs={[
          {
            id: "customers",
            label: "Customers",
            panel: (
              <div className="jw-stack">
                <EntityList<Cust>
                  entity="customer"
                  columns={columns}
                  to={(r) => `/customers/${r.id}`}
                  empty={
                    <Empty icon="users" title="No customers yet">
                      <p>Add customers as they buy, or import your list from Excel. Customers who write on WhatsApp are matched by their number.</p>
                    </Empty>
                  }
                />
                {can("customers", "edit") && (
                  <section className="card jw-explain" data-pad aria-label="Import customers">
                    <Explained why="Have your customers in Excel or a CSV file? Import them all at once, with their mobile numbers, PAN and ring sizes.">
                      {(id) => (
                        <ButtonLink to="/import/customer" icon="upload" describedBy={id}>
                          Import customers
                        </ButtonLink>
                      )}
                    </Explained>
                  </section>
                )}
              </div>
            ),
          },
          {
            id: "enquiries",
            label: "Design enquiries",
            panel: (
              <EntityList<Enquiry>
                entity="enquiry"
                columns={enqColumns}
                onOpen={(r) => setParams({ tab: "enquiries", open: r.id }, { replace: true })}
                defaultStatus="new"
                empty={
                  <Empty icon="spark" title="No design enquiries here">
                    <p>A photo or "can you make this?" on WhatsApp or the website becomes a design enquiry. Add one from the counter with New design enquiry.</p>
                  </Empty>
                }
              />
            ),
          },
        ]}
      />
      <RecordDialog entity="customer" open={adding} onClose={() => setAdding(false)} title="Add a customer" saveLabel="Add the customer" onSaved={(r) => nav(`/customers/${r.id}`)} />
      <RecordDialog entity="enquiry" open={addingEnq} onClose={() => setAddingEnq(false)} exclude={["status"]} initial={{ source: "walk_in" }} title="New design enquiry" saveLabel="Add the enquiry" />
      <EnquiryDialog id={tab === "enquiries" ? openId : null} onClose={() => setParams({ tab: "enquiries" }, { replace: true })} />
    </>
  );
}

/** A design enquiry, with what to do next: book a consultation, start an order, or close it. */
function EnquiryDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const boot = useBoot();
  const can = useCan();
  const toast = useToast();
  const q = useRec<Enquiry>("enquiry", id);
  const save = useSaveRec<Enquiry>("enquiry");
  const [booking, setBooking] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [editing, setEditing] = useState(false);
  const e = q.data;
  const d = e?.data;
  const setStatus = (status: string, ok: string) => void save.mutateAsync({ id: e!.id, data: { status } }).then(() => toast(ok), (err: unknown) => toast(err instanceof Error ? err.message : "Couldn't change it.", "error"));
  return (
    <>
      <Dialog open={!!id && !booking && !ordering && !editing} onClose={onClose} title={d ? `${d.name}: ${labelOf(ENQUIRY_KINDS, d.kind).toLowerCase()}` : "Design enquiry"} size="medium">
        {q.isLoading ? (
          <Loading />
        ) : q.error || !e || !d ? (
          <ErrorNote error={q.error} />
        ) : (
          <div className="dialog__body">
            <p className="jw-headsub">
              <Status options={ENQUIRY_STATUSES} value={d.status} />
              <span className="muted small">
                From {labelOf(SOURCES, d.source).toLowerCase()} · {dayLabel(e.created_at.slice(0, 10), boot.today)}
              </span>
            </p>
            {d.message && <blockquote className="jw-quote">{d.message}</blockquote>}
            <KeyValues
              items={[
                ["Brief", d.brief],
                ["Piece", labelOf(CATEGORIES, d.category)],
                ["Metal", pLabel(d.purity)],
                ["Budget", d.budget ? money(d.budget) : ""],
                ["Needed by", d.needed_by ? dayLabel(d.needed_by, boot.today) : ""],
                ["Occasion", d.occasion],
                ["Mobile", d.phone ? phone(d.phone) : ""],
                ["Customer", d.customer_id ? <Link key="c" to={`/customers/${d.customer_id}`}>Open their record</Link> : "Not a customer yet"],
              ]}
            />
            {(d.photos ?? []).length > 0 &&
              (can("messages") ? (
                <div className="jw-thumbs" role="list" aria-label="Their photos">
                  {(d.photos ?? []).map((f) => (
                    <a key={f} role="listitem" className="jw-thumb" href={`/api/files/${f}`} target="_blank" rel="noreferrer">
                      <img src={`/api/files/${f}`} alt="Their photo" loading="lazy" />
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="muted small">They sent a photo; it's in the WhatsApp chat.</p>
              ))}
            {d.order_id && (
              <Note tone="good" icon="sparkles">
                An order was started from it. <Link to={`/orders/${d.order_id}`}>Open the order</Link>
              </Note>
            )}
            <div className="dialog__actions jw-enqacts">
              {can("customers", "edit") && (
                <Button variant="quiet" icon="edit" onClick={() => setEditing(true)}>
                  Change
                </Button>
              )}
              {can("customers", "edit") && !["ordered", "closed"].includes(d.status) && (
                <Button variant="quiet" onClick={() => setStatus("closed", `${d.name}'s enquiry closed`)}>
                  Close it
                </Button>
              )}
              {can("consultations", "edit") && !d.consultation_id && !d.order_id && (
                <Button icon="calendar" onClick={() => setBooking(true)}>
                  Book a consultation
                </Button>
              )}
              {can("orders", "edit") && !d.order_id && (
                <Button variant="primary" icon="sparkles" onClick={() => setOrdering(true)}>
                  Start an order
                </Button>
              )}
            </div>
          </div>
        )}
      </Dialog>
      {e && d && (
        <>
          <BookDialog open={booking} onClose={() => setBooking(false)} preset={{ enquiry_id: e.id, name: d.name, phone: d.phone, topic: d.brief.slice(0, 120) || labelOf(ENQUIRY_KINDS, d.kind), customer_id: d.customer_id || undefined }} />
          <NewOrderDialog open={ordering} onClose={() => setOrdering(false)} preset={{ from: "enquiry", id: e.id }} />
          <RecordDialog entity="enquiry" id={e.id} open={editing} onClose={() => setEditing(false)} title={`Change ${d.name}'s enquiry`} />
        </>
      )}
    </>
  );
}

/** "repairs, savings plans or old gold". */
const listWords = (w: string[], and = "or") => (w.length <= 1 ? (w[0] ?? "") : `${w.slice(0, -1).join(", ")} ${and} ${w[w.length - 1]}`);

interface CustomerView {
  customer: Rec<Cust>;
  orders?: { id: string; number: string; title: string; stage: string; stage_label: string; due: string; status: string }[];
  repairs?: RepairView[];
  plans?: PlanView[];
  oldgold?: Rec<OldGold>[];
  consultations?: Rec<Consult>[];
  invoices?: { id: string; number: string; date: string; total: number | null; paid: number; status: string }[];
  enquiries: Rec<Enquiry>[];
  /** Campaigns and loyalty module, while it's on for this role. */
  points?: CustomerPoints;
}

export function CustomerPage() {
  const { id = "" } = useParams();
  const q = useApi<CustomerView>(`/jewellery/customers/${id}`);
  const back = { to: "/customers", label: "Customers" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Customer" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Customer" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <CustomerView v={q.data} key={id} />;
}

function CustomerView({ v }: { v: CustomerView }) {
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const c = v.customer;
  const d = c.data;
  const [dialog, setDialog] = useState<"edit" | "occasions" | "order" | "book" | null>(null);
  const [sent, setSent] = useState<{ link: string; expires?: string } | null>(null);
  const send = useAction(() => post<{ ok: boolean; link: string; expires: string }>(`/jewellery/customers/${c.id}/page-link`));
  useEffect(() => setSent(null), [c.id]);
  const invStatuses = entity("invoice")?.statuses;
  // The parts this role sees, and which of them are empty (said in one line instead of a card each).
  const parts: [string, unknown[] | undefined][] = [
    ["custom orders", v.orders],
    ["bills", v.invoices],
    ["repairs", v.repairs],
    ["savings plans", v.plans],
    ["old gold", v.oldgold],
    ["consultations", v.consultations],
  ];
  const shownParts = parts.filter(([, x]) => x !== undefined).length;
  const empties = parts.filter(([, x]) => x !== undefined && x.length === 0).map(([w]) => w);
  return (
    <>
      <PageHead
        back={{ to: "/customers", label: "Customers" }}
        title={d.name}
        sub={[d.phone ? phone(d.phone) : "No mobile number", d.ring_size ? `ring size ${d.ring_size}` : "", d.pan ? "PAN on file" : d.form60 ? "Form 60 on file" : "no PAN on file"].filter(Boolean).join(" · ")}
        actions={
          <>
            {can("orders", "edit") && (
              <Button variant="primary" icon="sparkles" onClick={() => setDialog("order")}>
                New custom order
              </Button>
            )}
            {can("billing", "edit") && (
              <Button icon="receipt" onClick={() => nav("/bills/new", { state: { customerId: c.id } })}>
                Make a bill
              </Button>
            )}
            {can("consultations", "edit") && (
              <Button icon="calendar" onClick={() => setDialog("book")}>
                Book a consultation
              </Button>
            )}
            {can("customers", "edit") && (
              <Button variant="quiet" icon="edit" onClick={() => setDialog("edit")}>
                Change details
              </Button>
            )}
          </>
        }
      />
      <div className="grid-3 jw-custpage">
        <div className="jw-stack">
          {v.orders && v.orders.length > 0 && (
            <Card title="Custom orders" sub={v.orders.length ? undefined : "Orders made for them show here with their stage."}>
              {v.orders.length ? (
                <ul className="list jw-list">
                  {v.orders.map((o) => (
                    <li key={o.id}>
                      <div className="list__main">
                        <Link className="list__title" to={`/orders/${o.id}`}>
                          {o.title}
                        </Link>
                        <span className="list__sub">
                          {o.number}
                          {o.due && !["delivered", "cancelled"].includes(o.status) ? ` · due ${dayLabel(o.due, boot.today)}` : ""}
                        </span>
                      </div>
                      <Badge tone={o.status === "cancelled" ? "bad" : o.stage === "ready" ? "good" : o.stage === "delivered" ? "neutral" : "brand"}>{o.status === "cancelled" ? "Cancelled" : o.stage_label || labelOf(ORDER_STAGES, o.stage)}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No custom orders yet.</p>
              )}
            </Card>
          )}
          {v.invoices && v.invoices.length > 0 && (
            <Card title="Bills">
              {v.invoices.length ? (
                <ul className="list jw-list">
                  {v.invoices.map((i) => (
                    <li key={i.id}>
                      <div className="list__main">
                        <Link className="list__title" to={`/bills/${i.id}`}>
                          {i.number || "Draft bill"}
                        </Link>
                        <span className="list__sub">
                          {dayLabel(i.date, boot.today)} · {money(i.total)}
                          {i.paid ? `, ${money(i.paid)} paid` : ""}
                        </span>
                      </div>
                      <Status options={invStatuses} value={i.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No bills yet.</p>
              )}
            </Card>
          )}
          {v.repairs && v.repairs.length > 0 && (
            <Card title="Repairs">
              {v.repairs.length ? (
                <ul className="list jw-list">
                  {v.repairs.map((r) => (
                    <li key={r.id}>
                      <div className="list__main">
                        <Link className="list__title" to={`/repairs?open=${r.id}`}>
                          {r.item}
                        </Link>
                        <span className="list__sub">{[r.number, r.work_label, r.status === "ready" || r.status === "delivered" ? "" : r.ready_by_label ? `ready by ${r.ready_by_label}` : ""].filter(Boolean).join(" · ")}</span>
                      </div>
                      <Badge tone={r.status === "ready" ? "good" : r.status === "delivered" ? "neutral" : "info"}>{r.status_label}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No repairs.</p>
              )}
            </Card>
          )}
          {v.plans && v.plans.length > 0 && (
            <Card title="Savings plans">
              {v.plans.length ? (
                <ul className="list jw-list">
                  {v.plans.map((p) => (
                    <li key={p.id}>
                      <div className="list__main">
                        <Link className="list__title" to={`/plans?open=${p.id}`}>
                          {p.number}: {p.scheme}
                        </Link>
                        <span className="list__sub">
                          {p.monthly.label} a month · {p.paid_count} of {p.months} paid · {p.paid.label} in
                        </span>
                      </div>
                      <Badge tone={p.status === "matured" ? "good" : p.status === "active" ? "info" : "neutral"}>{p.status_label}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No savings plans.</p>
              )}
            </Card>
          )}
          {v.oldgold && v.oldgold.length > 0 && (
            <Card title="Old gold">
              {v.oldgold.length ? (
                <ul className="list jw-list">
                  {v.oldgold.map((x) => (
                    <li key={x.id}>
                      <div className="list__main">
                        <span className="list__title">
                          {x.data.number}: {money(x.data.value)}
                        </span>
                        <span className="list__sub">
                          {dayLabel(x.data.date, boot.today)} · {g3(x.data.net)} net, {g3(x.data.fine)} pure · {money(Math.max(0, (x.data.value ?? 0) - (x.data.used ?? 0)))} left to use
                        </span>
                      </div>
                      <Status options={OLD_GOLD_STATUSES} value={x.data.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No old gold exchanged.</p>
              )}
            </Card>
          )}
          {v.consultations && v.consultations.length > 0 && (
            <Card title="Consultations">
              <ul className="list jw-list">
                {v.consultations.map((x) => (
                  <li key={x.id}>
                    <div className="list__main">
                      <Link className="list__title" to={`/consultations?open=${x.id}`}>
                        {x.data.topic || "Design consultation"}
                      </Link>
                      <span className="list__sub">
                        {atLabel(x.data.start, boot.today)} · {x.data.mode === "video" ? "video call" : "in the studio"}
                      </span>
                    </div>
                    <Status options={entity("consultation")?.statuses} value={x.data.status} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {v.enquiries.length > 0 && (
            <Card title="Design enquiries">
              <ul className="list jw-list">
                {v.enquiries.map((x) => (
                  <li key={x.id}>
                    <div className="list__main">
                      <Link className="list__title" to={`/customers?tab=enquiries&open=${x.id}`}>
                        {labelOf(ENQUIRY_KINDS, x.data.kind)}
                      </Link>
                      <span className="list__sub jw-clamp">{x.data.brief || x.data.message}</span>
                    </div>
                    <Status options={ENQUIRY_STATUSES} value={x.data.status} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {empties.length > 0 && empties.length === shownParts ? (
            <Card>
              <Empty icon="users" title="Nothing here yet">
                <p>
                  {firstWord(d.name)}'s {listWords(empties, "and")} show here as they buy from the studio.
                </p>
              </Empty>
            </Card>
          ) : empties.length > 0 ? (
            <p className="muted small">No {listWords(empties)} yet.</p>
          ) : null}
        </div>
        <aside className="jw-stack" aria-label="About them">
          <Card title="About them">
            <KeyValues
              items={[
                ["Mobile", d.phone ? phone(d.phone) : <span className="muted">Not on file</span>],
                ["Email", d.email],
                ["PAN", d.pan ? <Code key="p" value={d.pan} what="PAN" /> : d.form60 ? "Form 60 on file (no PAN)" : <span className="muted">Not on file. Bills above ₹2 lakh need it.</span>],
                ["Ring size", d.ring_size],
                ["What they like", d.preferences],
                ["Language", labelOf(LANGUAGES, d.language)],
                ["Came from", labelOf(SOURCES, d.source)],
                ["Address", d.address],
                ["Notes", d.notes],
              ]}
            />
          </Card>
          <Card title="Occasions" sub={d.greetings ? "Greetings go on WhatsApp on the day." : "They haven't said yes to greetings, so none are sent."} actions={can("customers", "edit") && <Button size="small" icon="edit" onClick={() => setDialog("occasions")}>Change</Button>}>
            {(d.occasions ?? []).length ? (
              <ul className="list jw-list">
                {(d.occasions ?? []).map((o, i) => (
                  <li key={o.id ?? i}>
                    <div className="list__main">
                      <span className="list__title">{o.what === "birthday" ? "Birthday" : o.what === "anniversary" ? "Anniversary" : "Occasion"}</span>
                      <span className="list__sub">{[o.date ? new Date(`${o.date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }) : "", o.who].filter(Boolean).join(" · ")}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No birthdays or anniversaries yet. Add them and they show on Today the week before.</p>
            )}
          </Card>
          {v.points && <CustomerPointsCard customerId={v.customer.id} name={d.name} p={v.points} />}
          {can("customers", "edit") && (
            <Card title="Their own page">
              <Explained why={`Sends ${firstWord(d.name)} a WhatsApp link to their own page: their orders with any design to approve, repairs, savings plans and bills. It needs no password, so it goes only to their own number.`}>
                {(db) => (
                  <Button
                    icon="send"
                    disabled={!d.phone}
                    busy={send.isPending}
                    aria-describedby={db}
                    onClick={() =>
                      void send.mutateAsync(undefined).then(
                        (r) => {
                          setSent({ link: r.link, expires: r.expires });
                          toast(r.ok ? `Sent to ${d.name} on WhatsApp` : "Couldn't send it on WhatsApp; share the link another way");
                        },
                        (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't send it.", "error"),
                      )
                    }
                  >
                    Send their page link
                  </Button>
                )}
              </Explained>
              {!d.phone && <p className="muted small jw-gap-top">Add their mobile number first.</p>}
              {sent && (
                <div className="jw-linkbar jw-gap-top">
                  <span className="jw-linkbar__url">{sent.link.replace(/^https?:\/\//, "")}</span>
                  <CopyButton value={sent.link} label="Copy their page link" />
                </div>
              )}
            </Card>
          )}
        </aside>
      </div>
      <RecordDialog entity="customer" id={c.id} open={dialog === "edit"} onClose={() => setDialog(null)} title={`Change ${d.name}`} />
      <RecordDialog entity="customer" id={c.id} open={dialog === "occasions"} onClose={() => setDialog(null)} only={["occasions", "greetings"]} title={`${firstWord(d.name)}'s occasions`} intro="Birthdays and anniversaries, theirs or their family's. Greetings go on WhatsApp only if they've said yes." />
      <NewOrderDialog open={dialog === "order"} onClose={() => setDialog(null)} preset={{ from: "customer", customerId: c.id }} />
      <BookDialog open={dialog === "book"} onClose={() => setDialog(null)} preset={{ customer_id: c.id }} />
    </>
  );
}
