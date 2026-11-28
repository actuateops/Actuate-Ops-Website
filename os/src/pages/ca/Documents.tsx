// Documents: everything clients send, read and checked. Bills that fail a
// check (or that nobody could read) wait under "Check this" for a person;
// the rest are accepted into the registers or set aside.

import { useEffect, useId, useState } from "react";
import { useSearchParams } from "react-router";
import { keepPreviousData, useQueries } from "@tanstack/react-query";
import type { Rec } from "../../../shared/schema.ts";
import { formatMonth } from "../../../shared/dates.ts";
import { money, num, plural } from "../../../shared/format.ts";
import { get, post, qs, type ListResult } from "../../lib/api.ts";
import { useApi } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { RefPicker } from "../../components/fields.tsx";
import { Button, Empty, ErrorNote, Explained, Loading, Note, PageHead, Pager, SearchBox, Segmented } from "../../components/ui.tsx";
import { ChecksBadge, GroupTable, MONTH_RE, MonthSelect, cameBy, labelOf, toggleIds, useDebounced, useRun, type Col, type Doc } from "./common.tsx";
import { UploadDialog } from "./UploadDialog.tsx";

const TABS = [
  { value: "needs_review", label: "Check this" },
  { value: "new", label: "Just in" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
] as const;
type TabValue = (typeof TABS)[number]["value"];

const EMPTY: Record<TabValue, [string, string]> = {
  needs_review: ["Nothing to check", "Bills wait here once they're read and checked, until a person accepts them. Any that failed a check are flagged."],
  new: ["Nothing being read", "Documents sit here for a moment while they're read and checked."],
  accepted: ["No accepted documents yet", "Accepted bills go into the GST registers and the Tally export."],
  rejected: ["Nothing rejected", "Documents set aside, such as duplicates or bills that aren't the client's, show here."],
};

const PAGE = 100;

export function Documents() {
  const boot = useBoot();
  const can = useCan();
  const edit = can("documents", "edit");
  const [sp, setSp] = useSearchParams();
  const asked = sp.get("status") ?? "";
  const status: TabValue = TABS.find((t) => t.value === asked)?.value ?? "needs_review";
  const client = sp.get("client") ?? "";
  const period = MONTH_RE.test(sp.get("period") ?? "") ? sp.get("period")! : "";
  const [text, setText] = useState("");
  const search = useDebounced(text.trim());
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [uploading, setUploading] = useState(false);
  const [live, setLive] = useState(false);
  const { run, busy } = useRun();
  const clientId = useId();
  const monthId = useId();
  const base = { parent: client || undefined, q: search || undefined };
  const poll = live ? 4000 : false;

  // Counts for each status (straight from the server when no month is chosen).
  const counted = useQueries({
    queries: TABS.map((t) => {
      const path = `/r/doc${qs({ ...base, status: t.value, limit: 1 })}`;
      return { queryKey: ["api", path], queryFn: () => get<ListResult<Doc>>(path), enabled: !period, refetchInterval: poll };
    }),
  });
  // One status, a page at a time.
  const list = useApi<ListResult<Doc>>(period ? null : `/r/doc${qs({ ...base, status, limit: PAGE, offset })}`, { placeholderData: keepPreviousData, refetchInterval: poll });
  // With a month chosen: the client's documents (or the latest ones), filtered here by month.
  const cap = client ? 1000 : 2000;
  const all = useApi<ListResult<Doc>>(period ? `/r/doc${qs({ ...base, limit: cap })}` : null, { placeholderData: keepPreviousData, refetchInterval: poll });

  const inMonth = period ? (all.data?.items ?? []).filter((d) => d.data.period === period) : [];
  const counts: Record<string, number> = Object.fromEntries(TABS.map((t, i) => [t.value, period ? inMonth.filter((d) => d.status === t.value).length : (counted[i]?.data?.total ?? 0)]));
  const rows = period ? inMonth.filter((d) => d.status === status) : (list.data?.items ?? []);
  const q = period ? all : list;
  const reading = counts.new ?? 0;

  useEffect(() => setLive(reading > 0), [reading]);
  useEffect(() => {
    setOffset(0);
    setSelected(new Set());
  }, [status, client, period, search]);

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

  const selectable = edit && status !== "accepted";
  const accept = async () => {
    const ids = [...selected];
    const r = await run("accept", () => post<{ updated: number }>("/ca/docs/decide", { ids, status: "accepted" }), (x) => `${plural(x.updated, "document")} accepted`);
    if (r) setSelected(new Set());
  };

  const month = (r: Rec<Doc>) => (r.data.period ? formatMonth(r.data.period) : "No month");
  const columns: Col<Rec<Doc>>[] = [
    {
      key: "file",
      label: "File",
      render: (r) => (
        <>
          <span className="ca-filename" title={r.data.filename || undefined}>
            {r.data.filename || "Entered by hand"}
          </span>
          <span className="ca-sub">
            {[r.data.kind ? labelOf("doc", "kind", r.data.kind) : "Not sorted yet", cameBy(r.data.source)].filter(Boolean).join(" · ")}
          </span>
        </>
      ),
    },
    client
      ? { key: "month", label: "Month", render: (r) => month(r) }
      : {
          key: "client",
          label: "Client and month",
          render: (r) => (
            <>
              {r.data.client_name}
              <span className="ca-sub">{month(r)}</span>
            </>
          ),
        },
    {
      key: "party",
      label: "Supplier or customer",
      render: (r) => r.data.party || <span className="muted">{!r.data.kind ? "Not read yet" : r.data.kind === "bank_statement" || r.data.kind === "other" ? "Not a bill" : "Not found"}</span>,
    },
    { key: "total", label: "Total", align: "end", render: (r) => (r.data.total !== null && r.data.total !== undefined ? <span className="num">{money(r.data.total)}</span> : <span className="muted">None</span>) },
    { key: "checks", label: "Checks", render: (r) => <ChecksBadge checks={r.data.checks} status={r.status} /> },
  ];
  const filtered = !!(client || period || search);
  const [emptyTitle, emptyText] = EMPTY[status];

  return (
    <>
      <PageHead
        title="Documents"
        sub="Everything clients send on WhatsApp, through their upload link or by email, read and checked. Anything that needs a person waits under Check this, with failed checks flagged."
        actions={
          edit && (
            <Button variant="primary" icon="upload" onClick={() => setUploading(true)}>
              Upload documents
            </Button>
          )
        }
      />

      <div className="ca-filters">
        <div className="ca-filter ca-filter--wide">
          <label htmlFor={clientId} className="sr-only">
            Client
          </label>
          <RefPicker id={clientId} entity="client" value={client} onChange={(v) => setParam("client", v)} placeholder="All clients" />
        </div>
        <div className="ca-filter">
          <label htmlFor={monthId} className="sr-only">
            Month
          </label>
          <MonthSelect id={monthId} value={period} onChange={(v) => setParam("period", v)} today={boot.today} placeholder="All months" />
        </div>
        <SearchBox value={text} onChange={setText} placeholder="Search documents" label="Search by file, supplier, GSTIN or invoice number" />
        <Button
          variant="quiet"
          disabled={!filtered}
          onClick={() => {
            setText("");
            setSp(
              (p) => {
                const n = new URLSearchParams(p);
                n.delete("client");
                n.delete("period");
                return n;
              },
              { replace: true },
            );
          }}
        >
          Clear filters
        </Button>
      </div>
      <div>
        <Segmented label="Show" value={status} onChange={(v) => setParam("status", v === "needs_review" ? "" : v)} options={TABS.map((t) => ({ value: t.value, label: t.label, count: counts[t.value] ?? 0 }))} />
      </div>

      {selectable && rows.length > 0 && (
        <Explained why="For bills you've looked through that are right as they are, even if a check flagged them. Accepted bills go into the registers and the Tally export.">
          {(id) => (
            <div className="ca-bulk">
              <span className="ca-bulk__count" aria-live="polite">
                {selected.size ? `${plural(selected.size, "document")} selected` : "None selected"}
              </span>
              <Button variant="primary" icon="check" aria-describedby={id} disabled={!selected.size} busy={busy("accept")} onClick={() => void accept()}>
                Accept selected
              </Button>
              <Button variant="quiet" disabled={!selected.size} onClick={() => setSelected(new Set())}>
                Clear selection
              </Button>
            </div>
          )}
        </Explained>
      )}

      {period && all.data && all.data.total > all.data.items.length && (
        <Note tone="neutral">
          Showing {formatMonth(period)} from the latest {num(all.data.items.length)} documents. Choose a client to see every document for the month.
        </Note>
      )}

      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : rows.length ? (
        <>
          <GroupTable
            groups={[{ key: "all", rows }]}
            columns={columns}
            caption={`Documents: ${TABS.find((t) => t.value === status)?.label}`}
            to={(r) => `/documents/${r.id}${client ? `?client=${client}` : ""}`}
            selected={selectable ? selected : undefined}
            onSelect={selectable ? (ids, on) => setSelected((s) => toggleIds(s, ids, on)) : undefined}
            rowLabel={(r) => r.data.filename || "this document"}
            stale={q.isPlaceholderData}
          />
          {!period && list.data && <Pager total={list.data.total} limit={PAGE} offset={offset} onChange={setOffset} />}
        </>
      ) : filtered ? (
        <Empty icon="search" title="No documents match">
          <p>Try another client, month or search, or clear the filters.</p>
        </Empty>
      ) : (
        <Empty icon="file" title={emptyTitle} action={edit && status !== "accepted" ? <Button icon="upload" onClick={() => setUploading(true)}>Upload documents</Button> : undefined}>
          <p>{emptyText}</p>
        </Empty>
      )}

      <UploadDialog open={uploading} onClose={() => setUploading(false)} clientId={client} period={period || undefined} />
    </>
  );
}
