// The DSC register: every client's digital signatures, who holds each
// token and when it expires, so renewals happen before a filing needs one.

import { useState } from "react";
import { Link } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { daysBetween } from "../../../shared/dates.ts";
import { useList } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Button, Empty, ErrorNote, Loading, PageHead, SearchBox, Segmented, Table, type Column } from "../../components/ui.tsx";
import { DaysLeft, labelOf, shortDate, type Dsc as DscData } from "./common.tsx";

type Show = "all" | "soon" | "expired";

export function Dsc() {
  const boot = useBoot();
  const can = useCan();
  const edit = can("dsc", "edit");
  const q = useList<DscData>("dsc", { limit: 1000, sort: "day" });
  const [show, setShow] = useState<Show>("all");
  const [text, setText] = useState("");
  const [dialog, setDialog] = useState<{ id?: string } | null>(null);

  const days = (r: Rec<DscData>) => daysBetween(boot.today, r.data.expires_on);
  const items = q.data?.items ?? [];
  const soon = items.filter((r) => days(r) >= 0 && days(r) <= 30);
  const expired = items.filter((r) => days(r) < 0);
  const needle = text.trim().toLowerCase();
  const rows = (show === "soon" ? soon : show === "expired" ? expired : items).filter((r) => !needle || `${r.data.holder} ${r.data.client_name}`.toLowerCase().includes(needle));

  const columns: Column<Rec<DscData>>[] = [
    { key: "holder", label: "Holder", render: (r) => r.data.holder },
    {
      key: "client",
      label: "Client",
      render: (r) => (
        <Link to={`/clients/${r.data.client_id}?tab=dsc`} onClick={(e) => e.stopPropagation()}>
          {r.data.client_name}
        </Link>
      ),
    },
    { key: "kind", label: "Class", wide: true, render: (r) => labelOf("dsc", "kind", r.data.kind) },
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
      <PageHead
        title="DSC register"
        sub="Every client's digital signatures, who holds each token and when it expires. Renew them before a filing needs one."
        actions={
          edit && (
            <Button variant="primary" icon="plus" onClick={() => setDialog({})}>
              Add DSC
            </Button>
          )
        }
      />
      <div className="ca-filters">
        <Segmented
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "All", count: items.length },
            { value: "soon", label: "Expiring in 30 days", count: soon.length },
            { value: "expired", label: "Expired", count: expired.length },
          ]}
        />
        <SearchBox value={text} onChange={setText} placeholder="Search holders or clients" label="Search digital signatures" />
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <Table
          rows={rows}
          columns={columns}
          onOpen={edit ? (r) => setDialog({ id: r.id }) : undefined}
          caption="Digital signatures"
          empty={
            items.length ? (
              <Empty icon={needle ? "search" : "check"} title={needle ? "No signatures match" : show === "expired" ? "Nothing has expired" : "Nothing expires in the next 30 days"}>
                <p>{needle ? "Try another name." : "Switch to All to see every signature."}</p>
              </Empty>
            ) : (
              <Empty icon="key" title="No digital signatures yet" action={edit ? <Button variant="primary" icon="plus" onClick={() => setDialog({})}>Add DSC</Button> : undefined}>
                <p>Add each client's DSC with its expiry date, and this register shows which need renewing.</p>
              </Empty>
            )
          }
        />
      )}
      <RecordDialog entity="dsc" id={dialog?.id ?? null} open={!!dialog} onClose={() => setDialog(null)} title={dialog?.id ? "Change digital signature" : "New digital signature"} saveLabel={dialog?.id ? undefined : "Add DSC"} />
    </>
  );
}
