// Notices: every GST, income tax and ROC notice the firm is handling, by
// reply date, with the demand and where the reply stands.

import { useState } from "react";
import { useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { EntityList } from "../../components/EntityList.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Button, Empty, PageHead, Status, type Column } from "../../components/ui.tsx";
import { DaysLeft, labelOf, shortDate, statusesOf, type Notice } from "./common.tsx";

export function Notices() {
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const edit = can("notices", "edit");
  const [adding, setAdding] = useState(false);
  const open = (r: Rec<Notice>) => r.data.status === "open" || r.data.status === "drafting";

  const columns: Column<Rec<Notice>>[] = [
    { key: "form", label: "Notice", render: (r) => r.data.form || "Notice" },
    { key: "client", label: "Client", render: (r) => r.data.client_name },
    { key: "authority", label: "From", render: (r) => labelOf("notice", "authority", r.data.authority) },
    {
      key: "due",
      label: "Reply by",
      render: (r) =>
        r.data.due_on ? (
          <span>
            {shortDate(r.data.due_on, boot.today)} {open(r) && <DaysLeft date={r.data.due_on} today={boot.today} within={7} />}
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
      <PageHead
        title="Notices"
        sub="GST, income tax and ROC notices for every client, by reply date, with the demand and a summary of each. A person always writes the reply."
        actions={
          edit && (
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
              Add notice
            </Button>
          )
        }
      />
      <div className="ca-entity">
        <EntityList<Notice>
          entity="notice"
          columns={columns}
          to={(r) => `/notices/${r.id}`}
          empty={
            <Empty icon="alert" title="No notices yet" action={edit ? <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add notice</Button> : undefined}>
              <p>When a notice arrives, add it and paste its text. You get a summary with the demand, the reply date and next steps.</p>
            </Empty>
          }
        />
      </div>
      <RecordDialog<Notice> entity="notice" open={adding} onClose={() => setAdding(false)} title="New notice" initial={{ assignee: boot.me?.id ?? "" }} onSaved={(r) => nav(`/notices/${r.id}`)} />
    </>
  );
}
