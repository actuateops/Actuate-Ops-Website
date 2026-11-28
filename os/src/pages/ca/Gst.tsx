// GST month-end for one client and month: the purchase and sales registers
// from the documents, their checks, GSTR-2B matched against the purchase
// register, an estimate of tax payable for the partner, and the Tally and
// Excel exports. Plain software throughout; nothing is filed from here.

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { keepPreviousData } from "@tanstack/react-query";
import { failed, type Check } from "../../../shared/checks.ts";
import type { ReconRow, ReconSummary } from "../../../shared/recon.ts";
import { formatMonth, prevMonth } from "../../../shared/dates.ts";
import { stateName, stateOfGstin } from "../../../shared/gst.ts";
import { money, num, plural } from "../../../shared/format.ts";
import { post } from "../../lib/api.ts";
import { useApi, useList } from "../../lib/data.ts";
import { useBoot, useCan, useIsAdmin } from "../../app/boot.tsx";
import { RefPicker } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Tabs } from "../../components/Tabs.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Explained, Loading, Note, PageHead, Stat, StatGrid, Status } from "../../components/ui.tsx";
import { ChecksBadge, DownloadBtn, GroupTable, LinkBtn, MONTH_RE, MonthNav, groupBy, labelOf, shortDate, stampText, statusesOf, useRun, type Col, type Doc, type Gstin } from "./common.tsx";

interface Voucher {
  id: string;
  doc_id: string;
  kind: string;
  status: string;
  filename: string;
  checks: Check[];
  date: string;
  number: string;
  party: string;
  gstin: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  total: number;
}

interface Totals {
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  total: number;
  count: number;
}

interface GstData {
  client: { id: string; name: string; gstins: Gstin[]; code: string };
  period: string;
  purchase: Voucher[];
  sales: Voucher[];
  totals: { purchase: Totals; sales: Totals };
  pending: number;
  others: { id: string; filename: string; kind: string; status: string | null }[];
  twob: { id: string; filename: string; gstin: string; count: number; uploaded: string } | null;
  recon: { rows: ReconRow[]; summary: ReconSummary } | null;
  estimate: { output: number; itc: number; payable: number };
}

const taxOf = (t: { cgst: number; sgst: number; igst: number; cess: number }) => t.cgst + t.sgst + t.igst + t.cess;

export function Gst() {
  const boot = useBoot();
  const [sp, setSp] = useSearchParams();
  const client = sp.get("client") ?? "";
  const home = prevMonth(boot.today.slice(0, 7));
  const period = MONTH_RE.test(sp.get("period") ?? "") ? sp.get("period")! : home;
  const q = useApi<GstData>(client ? `/ca/gst/${client}/${period}` : null, { placeholderData: keepPreviousData });
  const clientField = useId();
  const setParam = (k: string, v: string) =>
    setSp(
      (p) => {
        const n = new URLSearchParams(p);
        if (v) n.set(k, v);
        else n.delete(k);
        return n;
      },
      { replace: true },
    );

  return (
    <>
      <PageHead title="GST month-end" sub="The purchase and sales registers, their checks, the GSTR-2B match and the Tally export, for one client and month." />
      <div className="ca-filters">
        <div className="ca-filter ca-filter--wide">
          <label htmlFor={clientField} className="sr-only">
            Client
          </label>
          <RefPicker id={clientField} entity="client" value={client} onChange={(v) => setParam("client", v)} placeholder="Choose a client" />
        </div>
        <MonthNav month={period} onChange={(m) => setParam("period", m === home ? "" : m)} home={home} homeLabel="Last month" />
      </div>
      {!client ? (
        <Pick period={period} />
      ) : q.isLoading ? (
        <Loading />
      ) : q.error || !q.data ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <MonthEnd d={q.data} stale={q.isPlaceholderData} />
      )}
    </>
  );
}

/** Before a client is chosen: the months that still have bills waiting, as shortcuts. */
function Pick({ period }: { period: string }) {
  const waiting = useList<Doc>("doc", { status: "needs_review", limit: 300 });
  const groups = groupBy(waiting.data?.items ?? [], (d) => `${d.data.client_id}|${d.data.period}`)
    .map(([, docs]) => ({ client: docs[0]!.data.client_id, name: docs[0]!.data.client_name, period: docs[0]!.data.period, n: docs.length }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 6);
  return (
    <Card>
      <Empty icon="scale" title="Choose a client to see their month-end">
        <p>Pick a client above. {formatMonth(period)} is shown first, since its returns are the ones due now.</p>
      </Empty>
      {groups.length > 0 && (
        <>
          <h2 className="card__title">Months with bills still to check</h2>
          <ul className="link-list ca-shortcuts">
            {groups.map((g) => (
              <li key={`${g.client}|${g.period}`}>
                <Link to={`/gst?client=${g.client}&period=${g.period}`}>
                  <span>
                    {g.name}
                    <span className="ca-sub">
                      {g.period ? formatMonth(g.period) : "No month"}: {plural(g.n, "document")} to check
                    </span>
                  </span>
                  <Icon name="arrowRight" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function MonthEnd({ d, stale }: { d: GstData; stale: boolean }) {
  const boot = useBoot();
  const can = useCan();
  const admin = useIsAdmin();
  const edit = can("gst", "edit");
  const toast = useToast();
  const { run, busy } = useRun();
  const [warnings, setWarnings] = useState<string[]>([]);
  const file = useRef<HTMLInputElement>(null);
  const id = d.client.id;
  useEffect(() => setWarnings([]), [id, d.period]);

  const pTax = taxOf(d.totals.purchase);
  const sTax = taxOf(d.totals.sales);
  const recon = d.recon;
  const accepted = (vs: Voucher[]) => vs.filter((v) => v.status === "accepted").length;
  const exportUrl = (kind: "purchase" | "sales", format: "xml" | "csv") => `/api/ca/gst/${id}/${d.period}/export?kind=${kind}&format=${format}`;

  const upload2b = async (f: File) => {
    if (f.size > 7_500_000) return toast("That file is larger than 7.5 MB. Check it's the GSTR-2B JSON for one month.", "error");
    let json: unknown;
    try {
      json = JSON.parse(await f.text());
    } catch {
      return toast("That file isn't GSTR-2B JSON. Download GSTR-2B as JSON from the GST portal and try again.", "error");
    }
    const r = await run("2b", () => post<{ id: string; count: number; warnings: string[] }>(`/ca/gst/${id}/${d.period}/2b`, { json, filename: f.name }), (x) => `GSTR-2B read: ${plural(x.count, "invoice")}. The match below is up to date.`);
    if (r) setWarnings(r.warnings ?? []);
  };

  const gstins = (d.client.gstins ?? []).map((g) => `${g.gstin} (${stateName(stateOfGstin(g.gstin))})`).join(", ");
  return (
    <div className="ca-stack" data-stale={stale || undefined}>
      <div className="ca-panel-head">
        <div>
          <h2>
            {d.client.name}, {formatMonth(d.period)}
          </h2>
          <p>{gstins || "No GST registration on file. Add one on the client's page."}</p>
        </div>
        <div className="ca-panel-head__actions">
          <LinkBtn to={`/clients/${id}`} size="small" icon="briefcase">
            Client page
          </LinkBtn>
          {can("documents") && (
            <LinkBtn to={`/documents?client=${id}&period=${d.period}`} size="small" icon="file">
              Documents
            </LinkBtn>
          )}
        </div>
      </div>

      <StatGrid count={4}>
        <Stat label="Purchases with tax" value={money(d.totals.purchase.total)} detail={`${plural(d.totals.purchase.count, "bill")}, tax ${money(pTax)}`} />
        <Stat label="Sales with tax" value={money(d.totals.sales.total)} detail={`${plural(d.totals.sales.count, "invoice")}, tax ${money(sTax)}`} />
        <Stat
          label="Credit GSTR-2B supports"
          value={recon ? money(recon.summary.itc2b) : <span className="ca-stat-empty">No GSTR-2B yet</span>}
          detail={recon ? (recon.summary.itcAtRisk ? `${money(recon.summary.itcAtRisk)} at risk` : "Nothing at risk") : `The books claim ${money(pTax)}`}
        />
        <Stat label="Tax payable, estimate" value={money(d.estimate.payable)} detail={recon ? "Output tax less GSTR-2B credit. For the partner to check." : "Output tax less the books' credit. For the partner to check."} />
      </StatGrid>

      {d.pending > 0 && (
        <Note tone="warn">
          <p>
            {plural(d.pending, "document")} for {formatMonth(d.period)} still {d.pending === 1 ? "waits" : "wait"} for checking. Only accepted bills go into the Tally export.{" "}
            {can("documents") && <Link to={`/documents?client=${id}&period=${d.period}`}>Check them in Documents</Link>}
          </p>
        </Note>
      )}

      <Card title="Purchase register" sub="Purchase bills, expenses with a GSTIN, and debit and credit notes. Open a bill to check or correct it." pad={false}>
        <VoucherTable rows={d.purchase} totals={d.totals.purchase} noun="bill" caption="Purchase register" empty="No purchase bills for this month yet." />
      </Card>

      <Card title="GSTR-2B match" sub={d.twob ? `GSTR-2B for ${d.twob.gstin || "this client"} with ${plural(d.twob.count, "invoice")}, uploaded ${stampText(d.twob.uploaded, boot.tz)}.` : "Matches what suppliers filed against the purchase register, bill by bill."}>
        <div className="ca-stack">
          {edit && (
            <div className="ca-utils">
              <Explained why="On the GST portal, open the Returns dashboard for this month and download GSTR-2B as a JSON file (if it comes as a ZIP, upload the JSON inside it). Uploading again replaces the earlier file.">
                {(eid) => (
                  <Button icon="upload" aria-describedby={eid} busy={busy("2b")} onClick={() => file.current?.click()}>
                    Upload GSTR-2B
                  </Button>
                )}
              </Explained>
              <input
                ref={file}
                type="file"
                hidden
                accept=".json,application/json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void upload2b(f);
                }}
              />
            </div>
          )}
          {warnings.length > 0 && (
            <Note tone="warn">
              <ul className="ca-steps">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </Note>
          )}
          {recon ? (
            <Recon recon={recon} />
          ) : (
            <Empty icon="scale" title="No GSTR-2B for this month yet">
              <p>{edit ? "Upload it to see which bills suppliers have filed, which differ, and how much credit is at risk." : "Once it's uploaded, the match shows which bills suppliers have filed and how much credit is at risk."}</p>
            </Empty>
          )}
        </div>
      </Card>

      <Card title="Sales register" sub="Sales invoices, and rows from any sales register the client sent." pad={false}>
        <VoucherTable rows={d.sales} totals={d.totals.sales} noun="invoice" caption="Sales register" empty="No sales invoices for this month yet." />
      </Card>

      <Card title="Export" sub="The registers for Tally or Excel.">
        <Explained
          why={
            <>
              Only accepted bills are exported: {plural(accepted(d.purchase), "purchase bill")} and {plural(accepted(d.sales), "sales invoice")} this month. In Tally, import the XML file under Import of vouchers. Ledger names can be changed in{" "}
              {admin ? <Link to="/settings">Settings</Link> : "Settings, by a partner"}.
            </>
          }
        >
          {(eid) => (
            <div className="ca-downloads">
              <DownloadBtn href={exportUrl("purchase", "xml")} describedBy={eid}>
                Purchases for Tally (XML)
              </DownloadBtn>
              <DownloadBtn href={exportUrl("purchase", "csv")} describedBy={eid}>
                Purchases for Excel (CSV)
              </DownloadBtn>
              <DownloadBtn href={exportUrl("sales", "xml")} describedBy={eid}>
                Sales for Tally (XML)
              </DownloadBtn>
              <DownloadBtn href={exportUrl("sales", "csv")} describedBy={eid}>
                Sales for Excel (CSV)
              </DownloadBtn>
            </div>
          )}
        </Explained>
      </Card>

      {d.others.length > 0 && (
        <Card title="Other documents this month" sub="Not bills, so they're not in the registers: bank statements and anything else.">
          <ul className="list ca-list">
            {d.others.map((o) => (
              <li key={o.id}>
                <div className="list__main">
                  <Link to={`/documents/${o.id}`} className="list__title">
                    {o.filename || "Document"}
                  </Link>
                  <span className="list__sub">{o.kind ? labelOf("doc", "kind", o.kind) : "Not sorted yet"}</span>
                </div>
                <div className="list__end">
                  <Status options={statusesOf("doc")} value={o.status} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

type VCol = Col<Voucher> & { foot?: ReactNode };

function VoucherTable({ rows, totals, noun, caption, empty }: { rows: Voucher[]; totals: Totals; noun: string; caption: string; empty: string }) {
  const boot = useBoot();
  if (!rows.length)
    return (
      <Empty icon="receipt" title={empty}>
        <p>Bills appear here as the client's documents are read.</p>
      </Empty>
    );
  const amount = (n: number) => <span className="num">{money(n)}</span>;
  const cess = rows.some((v) => v.cess);
  const cols: VCol[] = [
    {
      key: "number",
      label: "Invoice",
      render: (v) => (
        <>
          <Link to={`/documents/${v.doc_id}`} className="table__link ca-nowrap">
            {v.number}
          </Link>
          <span className="ca-sub ca-nowrap">{shortDate(v.date, boot.today)}</span>
        </>
      ),
      foot: <span className="ca-nowrap">{`Total, ${plural(totals.count, noun)}`}</span>,
    },
    {
      key: "party",
      label: "Party and GSTIN",
      render: (v) => (
        <>
          {v.party}
          {v.kind && v.kind !== "purchase_bill" && v.kind !== "sales_invoice" && <span className="ca-sub">{labelOf("doc", "kind", v.kind)}</span>}
          <span className="ca-sub">{v.gstin ? <span className="ca-code ca-code--small">{v.gstin}</span> : "No GSTIN"}</span>
        </>
      ),
    },
    { key: "taxable", label: "Taxable", align: "end", render: (v) => amount(v.taxable), foot: amount(totals.taxable) },
    { key: "cgst", label: "CGST", align: "end", wide: true, render: (v) => amount(v.cgst), foot: amount(totals.cgst) },
    { key: "sgst", label: "SGST", align: "end", wide: true, render: (v) => amount(v.sgst), foot: amount(totals.sgst) },
    { key: "igst", label: "IGST", align: "end", wide: true, render: (v) => amount(v.igst), foot: amount(totals.igst) },
    ...(cess ? [{ key: "cess", label: "Cess", align: "end" as const, wide: true, render: (v: Voucher) => amount(v.cess), foot: amount(totals.cess) }] : []),
    { key: "total", label: "Total", align: "end", render: (v) => amount(v.total), foot: amount(totals.total) },
    {
      key: "status",
      label: "Status",
      // One badge: a bill waiting for a person says what failed, if anything did.
      render: (v) => (v.status !== "accepted" && failed(v.checks).length > 0 ? <ChecksBadge checks={v.checks} /> : <Status options={statusesOf("doc")} value={v.status} />),
    },
  ];
  const foot = (
    <tr>
      {cols.map((c, i) => (
        <td key={c.key} className={i === 0 ? "ca-first" : undefined} data-align={c.align} data-wide={c.wide || undefined} data-label={c.label}>
          {c.foot ?? null}
        </td>
      ))}
    </tr>
  );
  return <GroupTable groups={[{ key: "all", rows }]} columns={cols} caption={caption} foot={foot} />;
}

type ReconTab = "matched" | "differs" | "not_in_2b" | "not_in_books";

/** The match's note, with amount differences said in rupees. */
function noteOf(r: ReconRow): ReactNode {
  if (r.status === "differs" && r.book && r.twob && /^Amounts differ/.test(r.note)) {
    const dTax = taxOf(r.book) - taxOf(r.twob);
    if (dTax) return `Tax differs by ${money(Math.abs(dTax))}: ${dTax > 0 ? "the books claim more than the supplier filed" : "the supplier filed more than the books show"}.`;
    return `Taxable value differs by ${money(Math.abs(r.book.taxable - r.twob.txval))}.`;
  }
  return r.note || <span className="muted">Agrees</span>;
}

function Recon({ recon }: { recon: { rows: ReconRow[]; summary: ReconSummary } }) {
  const boot = useBoot();
  const s = recon.summary;
  const first: ReconTab = s.differs ? "differs" : s.notIn2b ? "not_in_2b" : s.notInBooks ? "not_in_books" : "matched";
  const [tab, setTab] = useState<ReconTab>(first);
  const rows = recon.rows.map((r, i) => ({ ...r, id: `${r.status}-${i}` }));
  type Row = (typeof rows)[number];
  const tax = (e: { igst: number; cgst: number; sgst: number; cess: number } | undefined) => (e ? taxOf(e) : null);
  const amount = (n: number | null, missing: string) => (n === null ? <span className="muted">{missing}</span> : <span className="num">{money(n)}</span>);
  const columns: Col<Row>[] = [
    {
      key: "party",
      label: "Supplier and GSTIN",
      render: (r) => (
        <>
          {r.book ? (
            <Link to={`/documents/${r.book.id}`} className="table__link">
              {r.book.party || r.twob?.trdnm}
            </Link>
          ) : (
            r.twob?.trdnm || "Supplier"
          )}
          <span className="ca-sub">
            <span className="ca-code ca-code--small">{r.book?.gstin || r.twob?.ctin}</span>
          </span>
        </>
      ),
    },
    {
      key: "number",
      label: "Invoice",
      render: (r) => {
        const a = r.book?.number;
        const b = r.twob?.inum;
        const date = r.book?.date || r.twob?.dt;
        return (
          <>
            <span className="ca-nowrap">{a || b}</span>
            {a && b && a !== b && <span className="ca-sub ca-nowrap">{b} in GSTR-2B</span>}
            {date && <span className="ca-sub ca-nowrap">{shortDate(date, boot.today)}</span>}
          </>
        );
      },
    },
    { key: "books", label: "Tax in books", align: "end", render: (r) => amount(tax(r.book), "Not in books") },
    { key: "twob", label: "Tax in GSTR-2B", align: "end", render: (r) => amount(tax(r.twob), "Not filed") },
    { key: "note", label: "Note", render: (r) => noteOf(r) },
  ];
  const panel = (status: ReconTab, empty: string) => {
    const list = rows.filter((r) => r.status === status);
    return list.length ? (
      <GroupTable groups={[{ key: status, rows: list }]} columns={columns} caption={`GSTR-2B match: ${status.replace(/_/g, " ")}`} />
    ) : (
      <Empty icon="check" title={empty} />
    );
  };
  const label = (text: string, n: number, tone?: "bad" | "warn") => (
    <>
      {text}
      {tone && n > 0 ? (
        <>
          {" "}
          <Badge tone={tone}>{num(n)}</Badge>
        </>
      ) : (
        <span className="ca-count">{num(n)}</span>
      )}
    </>
  );
  return (
    <div className="ca-stack">
      <StatGrid count={4}>
        <Stat label="Credit in the books" value={money(s.itcBooks)} detail="Tax on the purchase register" />
        <Stat label="Credit in GSTR-2B" value={money(s.itc2b)} detail="What suppliers have filed" />
        <Stat label="Credit at risk" value={money(s.itcAtRisk)} tone={s.itcAtRisk ? "bad" : undefined} detail={s.notIn2b ? `${plural(s.notIn2b, "bill")} not in GSTR-2B yet` : "Every bill is in GSTR-2B"} />
        <Stat label="In GSTR-2B, not in the books" value={money(s.itcMissing)} tone={s.itcMissing ? "warn" : undefined} detail={s.notInBooks ? `Ask the client for ${s.notInBooks === 1 ? "this bill" : "these bills"}` : "Nothing missing"} />
      </StatGrid>
      <Tabs
        label="GSTR-2B match"
        value={tab}
        onChange={(t) => setTab(t as ReconTab)}
        tabs={[
          { id: "matched", label: label("Matched", s.matched), panel: panel("matched", "Nothing matched yet") },
          { id: "differs", label: label("Amounts differ", s.differs, "warn"), panel: panel("differs", "No differences") },
          { id: "not_in_2b", label: label("Not in GSTR-2B", s.notIn2b, "bad"), panel: panel("not_in_2b", "Every bill in the books is in GSTR-2B") },
          { id: "not_in_books", label: label("Not in the books", s.notInBooks, "warn"), panel: panel("not_in_books", "Nothing in GSTR-2B is missing from the books") },
        ]}
      />
    </div>
  );
}
