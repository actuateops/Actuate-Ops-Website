// Everyone registered at the clinic, searchable by name, mobile or patient
// number, with medical alerts in red and recalls that are due. Shared by
// every clinic product; the line under the title is the product's own.

import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate } from "../../../shared/dates.ts";
import { phone } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { EntityList } from "../../components/EntityList.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Badge, Button, Empty, Explained, PageHead, type Column } from "../../components/ui.tsx";
import { AlertText, useClinic, type Patient } from "./kit.tsx";
import "./clinic.css";

export function Patients() {
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const { text, checkupRecalls } = useClinic();
  const [adding, setAdding] = useState(false);
  const edit = can("patients", "edit");
  const today = boot.today;
  const date = (d: string) => formatDate(d, { noYear: d.slice(0, 4) === today.slice(0, 4) });

  const columns: Column<Rec<Patient>>[] = [
    {
      key: "name",
      label: "Name",
      render: (r) => (
        <span className="dn-pname">
          <span>{r.data.name}</span>
          {r.data.alert && <AlertText text={r.data.alert} compact />}
        </span>
      ),
    },
    { key: "code", label: "Patient no.", wide: true, render: (r) => <span className="dn-code">{r.data.code}</span> },
    { key: "phone", label: "Mobile", render: (r) => (r.data.phone ? <span className="num">{phone(r.data.phone)}</span> : <span className="muted">Not given</span>) },
    { key: "last_visit", label: "Last visit", wide: true, render: (r) => (r.data.last_visit ? date(r.data.last_visit) : <span className="muted">No visits yet</span>) },
    // Check-up recalls, for a product that uses them (Dental's); OB/GYN OS sends its own screening recalls.
    ...(checkupRecalls
      ? [
          {
            key: "recall_due",
            label: "Recall due",
            render: (r: Rec<Patient>) =>
              !r.data.recall_due ? (
                <span className="muted">Not set</span>
              ) : r.data.recall_due <= today ? (
                <Badge tone="warn" dot>
                  Due {date(r.data.recall_due)}
                </Badge>
              ) : (
                date(r.data.recall_due)
              ),
          },
        ]
      : []),
  ];

  const importLink = (describedBy: string) => (
    <Link to="/import/patient" className="btn" data-variant="secondary" aria-describedby={describedBy}>
      <span className="btn__label">
        <Icon name="upload" />
        Import patients
      </span>
    </Link>
  );

  return (
    <>
      <PageHead
        title="Patients"
        sub={text.patientsAbout}
        actions={
          edit && (
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
              Add patient
            </Button>
          )
        }
      />
      <div className="dn-list">
        <EntityList<Patient>
          entity="patient"
          columns={columns}
          to={(r) => `/patients/${r.id}`}
          empty={
            <Empty icon="users" title="No patients yet" action={edit ? <Button icon="plus" onClick={() => setAdding(true)}>Add patient</Button> : undefined}>
              <p>Add patients one at a time as they visit, or import the list you already keep in Excel.</p>
            </Empty>
          }
        />
      </div>
      {edit && (
        <div className="dn-import">
          <Explained why="Bring your existing patient list from Excel or a CSV file, so you don't type it in again.">{importLink}</Explained>
        </div>
      )}
      <RecordDialog<Patient> entity="patient" open={adding} onClose={() => setAdding(false)} title="Add patient" saveLabel="Add patient" onSaved={(r) => nav(`/patients/${r.id}`)} />
    </>
  );
}
