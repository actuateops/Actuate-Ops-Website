// Clients: every client of the firm with their type, contact, retainer and
// who handles them. Add one by hand or import the whole list from Excel.

import { useState } from "react";
import { useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money } from "../../../shared/format.ts";
import { useCan } from "../../app/boot.tsx";
import { EntityList } from "../../components/EntityList.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Button, Empty, Explained, PageHead, Status, type Column } from "../../components/ui.tsx";
import { LinkBtn, Who, labelOf, statusesOf, type Client } from "./common.tsx";

export function Clients() {
  const can = useCan();
  const nav = useNavigate();
  const edit = can("clients", "edit");
  const [adding, setAdding] = useState(false);

  const columns: Column<Rec<Client>>[] = [
    {
      key: "name",
      label: "Name",
      render: (r) => (
        <span>
          {r.data.name}
          {r.data.status && r.data.status !== "active" && (
            <>
              {" "}
              <Status options={statusesOf("client")} value={r.data.status} />
            </>
          )}
        </span>
      ),
    },
    { key: "code", label: "Client no.", render: (r) => <span className="ca-code">{r.data.code}</span> },
    { key: "kind", label: "Type", render: (r) => labelOf("client", "kind", r.data.kind) || <span className="muted">Not set</span> },
    { key: "contact", label: "Contact", wide: true, render: (r) => r.data.contact || <span className="muted">Not set</span> },
    { key: "fee", label: "Retainer", align: "end", render: (r) => (r.data.fee ? <span className="num">{money(r.data.fee)}</span> : <span className="muted">None</span>) },
    { key: "assignee", label: "Handled by", render: (r) => <Who id={r.data.assignee} /> },
  ];

  return (
    <>
      <PageHead
        title="Clients"
        sub="Every client with their PAN, GSTINs, services and fees. Open one for their due dates, documents, notices and billing."
        actions={
          edit && (
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
              Add client
            </Button>
          )
        }
      >
        {edit && (
          <div className="ca-utils">
            <Explained why="Bring your client list in from Excel or a CSV file, with PAN, GSTINs and services. Due dates for the next three months are added for each client.">
              {(id) => (
                <LinkBtn to="/import/client" icon="upload" describedBy={id}>
                  Import clients
                </LinkBtn>
              )}
            </Explained>
          </div>
        )}
      </PageHead>
      <div className="ca-entity">
        <EntityList<Client>
          entity="client"
          columns={columns}
          to={(r) => `/clients/${r.id}`}
          empty={
            <Empty icon="briefcase" title="No clients yet" action={edit ? <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add client</Button> : undefined}>
              <p>{edit ? "Add your first client, or import your whole list from Excel with Import clients." : "A partner or manager adds clients here."}</p>
            </Empty>
          }
        />
      </div>
      <RecordDialog<Client> entity="client" open={adding} onClose={() => setAdding(false)} title="New client" onSaved={(r) => nav(`/clients/${r.id}`)} />
    </>
  );
}
