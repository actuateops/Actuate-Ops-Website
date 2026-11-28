// One client: who they are (PAN, GSTINs, services, who handles them), their
// upload link, and tabs for their due dates, documents by month, notices,
// signatures, tasks, fee invoices and time spent.

import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { CA_SERVICES, COMPLIANCE_STATUSES } from "../../../shared/entities.ts";
import { addDays, formatMonth } from "../../../shared/dates.ts";
import { panHolder, stateName, stateOfGstin } from "../../../shared/gst.ts";
import { duration, money, num, phone, plural } from "../../../shared/format.ts";
import { post } from "../../lib/api.ts";
import { useApi } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { ConfirmDialog } from "../../components/Dialog.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Tabs, type TabDef } from "../../components/Tabs.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Badge, Button, Card, CopyButton, Empty, ErrorNote, Explained, KeyValues, Loading, More, PageHead, Stat, StatGrid, Status, Table, type Column } from "../../components/ui.tsx";
import { DaysLeft, GroupTable, LinkBtn, Who, firstName, isOpen, labelOf, shortDate, statusesOf, useRun, type Client, type Col, type Comp, type Doc, type Dsc, type Group, type Invoice, type Notice, type Task, type Timesheet } from "./common.tsx";
import { TaskDialog } from "./TaskDialog.tsx";
import { UploadDialog } from "./UploadDialog.tsx";

interface MonthRow {
  period: string;
  count: number;
  accepted: number;
  review: number;
  twob: boolean;
}

interface ClientData {
  client: Rec<Client>;
  compliance: Rec<Comp>[];
  docs: Rec<Doc>[];
  months: MonthRow[];
  notices: Rec<Notice>[];
  dscs: Rec<Dsc>[];
  tasks: Rec<Task>[];
  invoices: Rec<Invoice>[];
  time: Rec<Timesheet>[];
  minutes: number;
  outstanding: number;
  conversation: string | null;
  portal: string | null;
  period: string;
}

type DialogState = { kind: "notice" | "dsc" | "timesheet" | "task" | "upload"; id?: string } | null;

const owed = (r: Rec<Invoice>) => (r.data.status === "draft" || r.data.status === "cancelled" ? 0 : Math.max(0, (r.amount ?? 0) - (r.data.paid ?? 0)));

export function ClientPage() {
  const { id = "" } = useParams();
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const q = useApi<ClientData>(id ? `/ca/clients/${id}` : null);
  const [editing, setEditing] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null);
  const { run, busy } = useRun();
  const back = { to: "/clients", label: "Clients" };

  if (q.isLoading)
    return (
      <>
        <PageHead title="Client" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Client" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );

  const d = q.data;
  const c = d.client;
  const x = c.data;
  const today = boot.today;
  const canLink = can("documents", "edit") && boot.links;
  const canSend = canLink && can("messages", "edit");

  const copyLink = async () => {
    let link = d.portal;
    if (!link) {
      const r = await run("copy", () => post<{ link: string }>(`/ca/clients/${c.id}/portal`, {}));
      if (!r) return;
      link = r.link;
    }
    try {
      await navigator.clipboard.writeText(link);
      toast("Upload link copied. Paste it into a message to the client.");
    } catch {
      toast("Couldn't copy. Select the link on this page and copy it instead.", "error");
    }
  };
  const sendLink = async () => {
    if (!x.phone) {
      toast("Add the client's mobile number first.", "error");
      setEditing(true);
      return;
    }
    const r = await run(
      "send",
      async () => {
        const { link } = await post<{ link: string }>(`/ca/clients/${c.id}/portal`, {});
        const text = `Hello ${firstName(x.contact || x.name)}, please send your bills and statements for ${formatMonth(d.period)} using this link:\n${link}\nIt opens on your phone and needs no password.\n${boot.brand.name}`;
        return post<{ id: string }>("/conversations", { phone: x.phone, name: x.name, text });
      },
      "Upload link sent on WhatsApp",
    );
    if (r) nav(`/messages/${r.id}`);
  };
  const newInvoice = async () => {
    const gstin = x.gstins?.[0]?.gstin ?? "";
    const firm = stateOfGstin(boot.business.gstin);
    const theirs = stateOfGstin(gstin);
    const r = await run("invoice", () =>
      post<Rec>("/r/invoice", {
        party_entity: "client",
        party_id: c.id,
        party_name: x.name,
        party_phone: x.phone || "",
        party_gstin: gstin,
        party_address: x.address || "",
        inter_state: !!(firm && theirs && firm !== theirs),
        date: today,
        items: [],
      }),
    );
    if (r) nav(`/billing/${r.id}`);
  };
  const rotate = async () => {
    await run("rotate", () => post<{ link: string }>(`/ca/clients/${c.id}/portal`, { rotate: true }), "New upload link made. The old one no longer works.");
    setRotating(false);
  };

  // Stats, only for the parts this role can see (2 to 4 of them).
  const open = d.compliance.filter((r) => isOpen(r.data.status));
  const overdue = open.filter((r) => r.data.due < today);
  const soon = open.filter((r) => r.data.due >= today && r.data.due <= addDays(today, 30));
  const toCheck = d.months.reduce((s, m) => s + m.review, 0);
  const unpaid = d.invoices.filter((r) => owed(r) > 0);
  const stats: ReactNode[] = [];
  if (can("compliance")) stats.push(<Stat key="due" label="Due in the next 30 days" value={num(soon.length)} tone={overdue.length ? "bad" : undefined} detail={overdue.length ? `${num(overdue.length)} overdue` : "Nothing overdue"} />);
  if (can("documents")) stats.push(<Stat key="docs" label="Documents to check" value={num(toCheck)} detail={toCheck ? "Waiting for a person" : "Nothing waiting"} />);
  if (can("billing")) stats.push(<Stat key="fees" label="Fees outstanding" value={money(d.outstanding)} detail={unpaid.length ? `${plural(unpaid.length, "invoice")} unpaid` : "All paid"} />);
  if (can("work")) stats.push(<Stat key="time" label="Time in the last 90 days" value={duration(d.minutes)} detail={plural(d.time.length, "entry", "entries")} />);

  const tabs: TabDef[] = [];
  const count = (n: number) => <span className="ca-count">{num(n)}</span>;
  if (can("compliance")) tabs.push({ id: "compliance", label: <>Compliance{count(open.length)}</>, panel: <ComplianceTab items={d.compliance} /> });
  if (can("documents")) tabs.push({ id: "documents", label: <>Documents{count(toCheck)}</>, panel: <DocumentsTab d={d} onUpload={() => setDialog({ kind: "upload" })} /> });
  if (can("notices")) tabs.push({ id: "notices", label: <>Notices{count(d.notices.filter((n) => n.data.status === "open" || n.data.status === "drafting").length)}</>, panel: <NoticesTab notices={d.notices} onAdd={() => setDialog({ kind: "notice" })} /> });
  if (can("dsc")) tabs.push({ id: "dsc", label: <>DSC{count(d.dscs.length)}</>, panel: <DscTab dscs={d.dscs} onAdd={() => setDialog({ kind: "dsc" })} onOpen={(sid) => setDialog({ kind: "dsc", id: sid })} /> });
  if (can("work")) tabs.push({ id: "tasks", label: <>Tasks{count(d.tasks.filter((t) => t.data.status !== "done").length)}</>, panel: <TasksTab tasks={d.tasks} onAdd={() => setDialog({ kind: "task" })} onOpen={(tid) => setDialog({ kind: "task", id: tid })} /> });
  if (can("billing")) tabs.push({ id: "billing", label: <>Billing{count(unpaid.length)}</>, panel: <BillingTab invoices={d.invoices} outstanding={d.outstanding} onNew={can("billing", "edit") ? () => void newInvoice() : undefined} busy={busy("invoice")} /> });
  if (can("work")) tabs.push({ id: "time", label: <>Time{count(d.time.length)}</>, panel: <TimeTab time={d.time} minutes={d.minutes} onAdd={() => setDialog({ kind: "timesheet" })} onOpen={(tid) => setDialog({ kind: "timesheet", id: tid })} /> });
  const tab = tabs.find((t) => t.id === sp.get("tab"))?.id ?? tabs[0]?.id ?? "";

  const kind = labelOf("client", "kind", x.kind);
  return (
    <>
      <PageHead
        back={back}
        title={
          <>
            {x.name}
            {x.status && x.status !== "active" && (
              <>
                {" "}
                <Status options={statusesOf("client")} value={x.status} />
              </>
            )}
          </>
        }
        sub={[x.code, kind, x.assignee ? null : "Not assigned to anyone yet"].filter(Boolean).join(" · ")}
        actions={
          <>
            {canLink && (
              <Button icon="copy" busy={busy("copy")} onClick={() => void copyLink()}>
                Copy upload link
              </Button>
            )}
            {canSend && (
              <Button variant="primary" icon="send" busy={busy("send")} onClick={() => void sendLink()}>
                Send upload link on WhatsApp
              </Button>
            )}
            {can("billing", "edit") && (
              <Button icon="receipt" busy={busy("invoice")} onClick={() => void newInvoice()}>
                New invoice
              </Button>
            )}
            {can("clients", "edit") && (
              <Button variant={canSend ? "secondary" : "primary"} icon="edit" onClick={() => setEditing(true)}>
                Edit client
              </Button>
            )}
          </>
        }
      />

      <Card>
        <div className="ca-client">
          <div>
            <KeyValues
              items={[
                [
                  "PAN",
                  x.pan ? (
                    <span className="ca-gstin">
                      <span className="ca-code">{x.pan}</span>
                      <CopyButton value={x.pan} label="Copy PAN" />
                      <span className="ca-sub">{panHolder(x.pan)}</span>
                    </span>
                  ) : (
                    <span className="muted">Not added</span>
                  ),
                ],
                [
                  "GST registrations",
                  x.gstins?.length ? (
                    <div className="ca-gstins">
                      {x.gstins.map((g) => (
                        <span key={g.id || g.gstin} className="ca-gstin">
                          <span className="ca-code">{g.gstin}</span>
                          <CopyButton value={g.gstin} label={`Copy GSTIN ${g.gstin}`} />
                          <span className="ca-sub">
                            {[stateName(stateOfGstin(g.gstin)), g.filing === "qrmp" ? "Files quarterly (QRMP)" : "Files monthly", g.trade_name && g.trade_name !== x.name ? g.trade_name : ""].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="muted">Not registered for GST</span>
                  ),
                ],
                [
                  "TAN",
                  x.tan ? (
                    <span className="ca-gstin">
                      <span className="ca-code">{x.tan}</span>
                      <CopyButton value={x.tan} label="Copy TAN" />
                    </span>
                  ) : null,
                ],
                [
                  "Contact",
                  x.contact || x.phone || x.email ? (
                    <span>
                      {x.contact}
                      {x.phone && <span className="ca-sub">{phone(x.phone)}</span>}
                      {x.email && (
                        <span className="ca-sub">
                          <a href={`mailto:${x.email}`}>{x.email}</a>
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="muted">Not added</span>
                  ),
                ],
                [
                  "Services",
                  x.services?.length ? (
                    <span className="chips">
                      {x.services.map((s) => (
                        <Badge key={s} tone="brand">
                          {CA_SERVICES.find((o) => o.value === s)?.label ?? s}
                        </Badge>
                      ))}
                    </span>
                  ) : (
                    <span className="muted">None yet, so no due dates are added</span>
                  ),
                ],
                ["Retainer", x.fee ? `${money(x.fee)} a month` : <span className="muted">None</span>],
                ["Handled by", <Who key="who" id={x.assignee} />],
              ]}
            />
            <More>
              <KeyValues
                items={[
                  ["CIN or LLPIN", x.cin ? <span className="ca-code">{x.cin}</span> : null],
                  ["Group", x.group],
                  ["Address", x.address],
                  ["Language for messages", labelOf("client", "language", x.language)],
                  ["Tax audit", x.audit ? "Applies, so the return is due on 31 October" : "Doesn't apply"],
                  ["Notes", x.notes ? <span className="ca-text">{x.notes}</span> : null],
                ]}
              />
            </More>
          </div>
          <aside className="ca-portal" aria-label="Upload link">
            <p className="ca-portal__title">
              <Icon name="link" />
              Upload link
            </p>
            {!boot.links ? (
              <p className="small">Public links aren't set up on this install yet, so clients can't upload on their own. Staff can still upload for them.</p>
            ) : d.portal ? (
              <p className="ca-portal__link">{d.portal}</p>
            ) : (
              <p className="small">No link yet. Copy upload link makes one.</p>
            )}
            {canLink && (
              <Explained why="The client opens this link on their phone to send bills. It needs no password. Make a new link if it reached the wrong person: the old one stops working.">
                {(eid) => (
                  <Button size="small" icon="refresh" aria-describedby={eid} busy={busy("rotate")} onClick={() => setRotating(true)}>
                    Make a new link
                  </Button>
                )}
              </Explained>
            )}
            {d.conversation && can("messages") && (
              <Link to={`/messages/${d.conversation}`} className="ca-more">
                Open the WhatsApp chat
              </Link>
            )}
          </aside>
        </div>
      </Card>

      {stats.length >= 2 && <StatGrid count={stats.length}>{stats}</StatGrid>}

      {tabs.length > 0 && (
        <Tabs
          tabs={tabs}
          value={tab}
          label={`${x.name}: records`}
          onChange={(t) =>
            setSp(
              (p) => {
                const n = new URLSearchParams(p);
                n.set("tab", t);
                return n;
              },
              { replace: true },
            )
          }
        />
      )}

      <RecordDialog<Client> entity="client" id={c.id} open={editing} onClose={() => setEditing(false)} title={`Edit ${x.name}`} canDelete={false} />
      <RecordDialog entity="notice" open={dialog?.kind === "notice"} onClose={() => setDialog(null)} initial={{ client_id: c.id, assignee: x.assignee }} onSaved={(r) => nav(`/notices/${r.id}`)} />
      <RecordDialog entity="dsc" id={dialog?.kind === "dsc" ? dialog.id : null} open={dialog?.kind === "dsc"} onClose={() => setDialog(null)} initial={dialog?.id ? undefined : { client_id: c.id }} title={dialog?.id ? "Change digital signature" : "New digital signature"} />
      <RecordDialog entity="timesheet" id={dialog?.kind === "timesheet" ? dialog.id : null} open={dialog?.kind === "timesheet"} onClose={() => setDialog(null)} initial={dialog?.id ? undefined : { client_id: c.id, user_id: boot.me?.id ?? "", date: today }} title={dialog?.id ? "Change time entry" : "Log time"} saveLabel={dialog?.id ? undefined : "Log time"} />
      <TaskDialog open={dialog?.kind === "task"} id={dialog?.kind === "task" ? dialog.id : null} onClose={() => setDialog(null)} clientId={c.id} initial={{ assignee: x.assignee }} />
      <UploadDialog open={dialog?.kind === "upload"} onClose={() => setDialog(null)} clientId={c.id} period={d.period} />
      <ConfirmDialog
        open={rotating}
        onClose={() => setRotating(false)}
        title="Make a new upload link?"
        body={<p>The old link stops working straight away. Send the new one to {x.contact || x.name} so they can keep sending bills.</p>}
        confirmLabel="Make a new link"
        busy={busy("rotate")}
        onConfirm={() => void rotate()}
      />
    </>
  );
}

function PanelHead({ text, children }: { text: ReactNode; children?: ReactNode }) {
  return (
    <div className="ca-panel-head">
      <p>{text}</p>
      {children && <div className="ca-panel-head__actions">{children}</div>}
    </div>
  );
}

function ComplianceTab({ items }: { items: Rec<Comp>[] }) {
  const boot = useBoot();
  const today = boot.today;
  const late = items.filter((r) => isOpen(r.data.status) && r.data.due < today);
  const coming = items.filter((r) => r.data.due >= today);
  const done = items.filter((r) => r.data.due < today && !isOpen(r.data.status)).sort((a, b) => b.data.due.localeCompare(a.data.due));
  const groups: Group<Rec<Comp>>[] = [
    { key: "late", late: true, label: <>Overdue<span className="ca-group__count">{plural(late.length, "item")}</span></>, rows: late },
    { key: "coming", label: <>Coming up<span className="ca-group__count">{plural(coming.length, "item")}</span></>, rows: coming },
    { key: "done", label: <>Recent<span className="ca-group__count">{plural(done.length, "item")}</span></>, rows: done },
  ].filter((g) => g.rows.length);
  const columns: Col<Rec<Comp>>[] = [
    {
      key: "form",
      label: "Return or form",
      render: (r) => (
        <>
          {r.data.form}
          <span className="ca-sub">{r.data.period}</span>
        </>
      ),
    },
    {
      key: "due",
      label: "Due",
      render: (r) => (
        <>
          {shortDate(r.data.due, today)}
          {isOpen(r.data.status) && r.data.due <= addDays(today, 7) && (
            <>
              {" "}
              <DaysLeft date={r.data.due} today={today} within={7} past="late" />
            </>
          )}
        </>
      ),
    },
    { key: "gstin", label: "GSTIN", wide: true, render: (r) => (r.data.gstin ? <span className="ca-code">{r.data.gstin}</span> : <span className="muted" aria-label="Not a GST return">–</span>) },
    { key: "who", label: "Who", render: (r) => <Who id={r.data.assignee} /> },
    {
      key: "status",
      label: "Status",
      render: (r) => (
        <>
          <Status options={COMPLIANCE_STATUSES} value={r.data.status} />
          {r.data.status === "filed" && r.data.ack && <span className="ca-sub ca-code ca-code--small">{r.data.ack}</span>}
        </>
      ),
    },
  ];
  return (
    <>
      <PanelHead text="Due items from the last four months and the months ahead.">
        <LinkBtn to="/compliance" size="small" icon="calendar">
          Open the calendar
        </LinkBtn>
      </PanelHead>
      {groups.length ? (
        <GroupTable groups={groups} columns={columns} caption="Due items for this client" to={(r) => `/compliance?month=${r.data.due.slice(0, 7)}`} />
      ) : (
        <Empty icon="calendar" title="No due dates yet">
          <p>Give the client their services with Edit client, and the due dates for the next three months are added.</p>
        </Empty>
      )}
    </>
  );
}

function DocumentsTab({ d, onUpload }: { d: ClientData; onUpload: () => void }) {
  const can = useCan();
  const id = d.client.id;
  const rows = d.months.map((m) => ({ ...m, id: m.period }));
  const columns: Column<MonthRow & { id: string }>[] = [
    { key: "month", label: "Month", render: (m) => formatMonth(m.period) },
    { key: "count", label: "Documents", align: "end", render: (m) => <span className="num">{num(m.count)}</span> },
    { key: "accepted", label: "Accepted", align: "end", render: (m) => <span className="num">{num(m.accepted)}</span> },
    { key: "review", label: "To check", align: "end", render: (m) => (m.review ? <Badge tone="warn">{num(m.review)}</Badge> : <span className="num muted">0</span>) },
    { key: "twob", label: "GSTR-2B", render: (m) => (m.twob ? <Badge tone="good">Uploaded</Badge> : <span className="muted">Not yet</span>) },
    {
      key: "gst",
      label: "Month-end",
      render: (m) =>
        can("gst") ? (
          <Link to={`/gst?client=${id}&period=${m.period}`} className="ca-more">
            GST month-end
          </Link>
        ) : null,
    },
  ];
  return (
    <>
      <PanelHead text={`What the client has sent, month by month. Documents sent now are filed under ${formatMonth(d.period)}.`}>
        {can("documents", "edit") && (
          <Button size="small" icon="upload" onClick={onUpload}>
            Upload documents
          </Button>
        )}
      </PanelHead>
      <Table
        rows={rows}
        columns={columns}
        to={(m) => `/documents?client=${id}&period=${m.period}`}
        caption="Documents by month"
        empty={
          <Empty icon="file" title="No documents yet">
            <p>Send the client their upload link, or upload documents for them.</p>
          </Empty>
        }
      />
    </>
  );
}

function NoticesTab({ notices, onAdd }: { notices: Rec<Notice>[]; onAdd: () => void }) {
  const boot = useBoot();
  const can = useCan();
  const rows = [...notices].sort((a, b) => (a.data.due_on || "9").localeCompare(b.data.due_on || "9"));
  const columns: Column<Rec<Notice>>[] = [
    { key: "form", label: "Notice", render: (r) => r.data.form || "Notice" },
    { key: "authority", label: "From", render: (r) => labelOf("notice", "authority", r.data.authority) },
    {
      key: "due",
      label: "Reply by",
      render: (r) =>
        r.data.due_on ? (
          <span>
            {shortDate(r.data.due_on, boot.today)}{" "}
            {(r.data.status === "open" || r.data.status === "drafting") && <DaysLeft date={r.data.due_on} today={boot.today} within={7} />}
          </span>
        ) : (
          <span className="muted">Not set</span>
        ),
    },
    { key: "demand", label: "Demand", align: "end", render: (r) => (r.data.demand ? <span className="num">{money(r.data.demand)}</span> : <span className="muted">None</span>) },
    { key: "status", label: "Status", render: (r) => <Status options={statusesOf("notice")} value={r.data.status} /> },
  ];
  return (
    <>
      <PanelHead text="GST, income tax and ROC notices, by reply date.">
        {can("notices", "edit") && (
          <Button size="small" icon="plus" onClick={onAdd}>
            Add notice
          </Button>
        )}
      </PanelHead>
      <Table
        rows={rows}
        columns={columns}
        to={(r) => `/notices/${r.id}`}
        caption="Notices"
        empty={
          <Empty icon="alert" title="No notices">
            <p>Add a notice when one arrives, and paste its text to get a summary.</p>
          </Empty>
        }
      />
    </>
  );
}

function DscTab({ dscs, onAdd, onOpen }: { dscs: Rec<Dsc>[]; onAdd: () => void; onOpen: (id: string) => void }) {
  const boot = useBoot();
  const can = useCan();
  const edit = can("dsc", "edit");
  const rows = [...dscs].sort((a, b) => a.data.expires_on.localeCompare(b.data.expires_on));
  const columns: Column<Rec<Dsc>>[] = [
    { key: "holder", label: "Holder", render: (r) => r.data.holder },
    { key: "kind", label: "Class", render: (r) => labelOf("dsc", "kind", r.data.kind) },
    { key: "provider", label: "Issued by", wide: true, render: (r) => labelOf("dsc", "provider", r.data.provider) || <span className="muted">Not set</span> },
    {
      key: "expires",
      label: "Expires",
      render: (r) => (
        <span>
          {shortDate(r.data.expires_on, boot.today)} <DaysLeft date={r.data.expires_on} today={boot.today} within={30} past="expired" />
        </span>
      ),
    },
    { key: "location", label: "Token is", render: (r) => labelOf("dsc", "location", r.data.location) },
  ];
  return (
    <>
      <PanelHead text="Digital signatures for this client, by expiry date.">
        {edit && (
          <Button size="small" icon="plus" onClick={onAdd}>
            Add DSC
          </Button>
        )}
      </PanelHead>
      <Table
        rows={rows}
        columns={columns}
        onOpen={edit ? (r) => onOpen(r.id) : undefined}
        caption="Digital signatures"
        empty={
          <Empty icon="key" title="No digital signatures">
            <p>Add the client's DSCs to be reminded before they expire.</p>
          </Empty>
        }
      />
    </>
  );
}

function TasksTab({ tasks, onAdd, onOpen }: { tasks: Rec<Task>[]; onAdd: () => void; onOpen: (id: string) => void }) {
  const boot = useBoot();
  const can = useCan();
  const edit = can("work", "edit");
  const rows = [...tasks].sort((a, b) => Number(a.data.status === "done") - Number(b.data.status === "done") || (a.data.due || "9").localeCompare(b.data.due || "9"));
  const columns: Column<Rec<Task>>[] = [
    { key: "title", label: "Task", render: (r) => r.data.title },
    {
      key: "due",
      label: "Due",
      render: (r) =>
        r.data.due ? (
          <span className={r.data.status !== "done" && r.data.due < boot.today ? "ca-late" : undefined}>
            {shortDate(r.data.due, boot.today)}
            {r.data.status !== "done" && r.data.due < boot.today ? ", overdue" : ""}
          </span>
        ) : (
          <span className="muted">No date</span>
        ),
    },
    { key: "who", label: "Who", render: (r) => <Who id={r.data.assignee} /> },
    { key: "status", label: "Status", render: (r) => <Status options={statusesOf("task")} value={r.data.status} /> },
  ];
  return (
    <>
      <PanelHead text="Work for this client, open tasks first.">
        {edit && (
          <Button size="small" icon="plus" onClick={onAdd}>
            New task
          </Button>
        )}
      </PanelHead>
      <Table
        rows={rows}
        columns={columns}
        onOpen={edit ? (r) => onOpen(r.id) : undefined}
        caption="Tasks"
        empty={
          <Empty icon="checklist" title="No tasks">
            <p>Add a task for anything the firm needs to do for this client.</p>
          </Empty>
        }
      />
    </>
  );
}

function BillingTab({ invoices, outstanding, onNew, busy }: { invoices: Rec<Invoice>[]; outstanding: number; onNew?: () => void; busy: boolean }) {
  const boot = useBoot();
  const columns: Column<Rec<Invoice>>[] = [
    { key: "number", label: "Invoice", render: (r) => r.data.number || "Draft" },
    { key: "date", label: "Date", render: (r) => shortDate(r.data.date, boot.today) },
    { key: "total", label: "Total", align: "end", render: (r) => <span className="num">{money(r.amount)}</span> },
    { key: "due", label: "Still owed", align: "end", render: (r) => (owed(r) ? <span className="num">{money(owed(r))}</span> : <span className="muted">Nothing</span>) },
    { key: "status", label: "Status", render: (r) => <Status options={statusesOf("invoice")} value={r.data.status} /> },
  ];
  return (
    <>
      <PanelHead text={outstanding ? `${money(outstanding)} outstanding across issued invoices.` : "Nothing outstanding."}>
        {onNew && (
          <Button size="small" icon="receipt" busy={busy} onClick={onNew}>
            New invoice
          </Button>
        )}
      </PanelHead>
      <Table
        rows={invoices}
        columns={columns}
        to={(r) => `/billing/${r.id}`}
        caption="Fee invoices"
        empty={
          <Empty icon="receipt" title="No invoices yet">
            <p>{onNew ? "Make the first fee invoice with New invoice." : "A partner or manager bills this client."}</p>
          </Empty>
        }
      />
    </>
  );
}

function TimeTab({ time, minutes, onAdd, onOpen }: { time: Rec<Timesheet>[]; minutes: number; onAdd: () => void; onOpen: (id: string) => void }) {
  const boot = useBoot();
  const can = useCan();
  const edit = can("work", "edit");
  const columns: Column<Rec<Timesheet>>[] = [
    { key: "date", label: "Date", render: (r) => shortDate(r.data.date, boot.today) },
    { key: "who", label: "Who", render: (r) => <Who id={r.data.user_id} /> },
    { key: "note", label: "What", render: (r) => r.data.note || <span className="muted">Not noted</span> },
    { key: "minutes", label: "Time", align: "end", render: (r) => <span className="num">{duration(r.data.minutes)}</span> },
  ];
  return (
    <>
      <PanelHead text={minutes ? `${duration(minutes)} logged in the last 90 days.` : "No time logged in the last 90 days."}>
        {edit && (
          <Button size="small" icon="clock" onClick={onAdd}>
            Log time
          </Button>
        )}
      </PanelHead>
      <Table
        rows={time}
        columns={columns}
        onOpen={edit ? (r) => onOpen(r.id) : undefined}
        caption="Time logged"
        empty={
          <Empty icon="clock" title="No time logged">
            <p>Log time spent on this client to see where the firm's hours go.</p>
          </Empty>
        }
      />
    </>
  );
}
