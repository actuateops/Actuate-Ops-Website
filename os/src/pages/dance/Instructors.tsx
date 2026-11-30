// The instructors: who teaches what, their batches and students, and the
// classes they've taught this month. How each is paid shows only to those
// with Instructor pay.

import { useState } from "react";
import { Link } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money, num, phone, plural } from "../../../shared/format.ts";
import { useCan, useIsAdmin } from "../../app/boot.tsx";
import { useApi } from "../../lib/data.ts";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Avatar, Badge, Button, ButtonLink, Card, Empty, ErrorNote, Loading, Note, PageHead } from "../../components/ui.tsx";
import { styleName, useLookups, type BatchLite, type Instructor } from "./common.tsx";

type Item = Rec<Instructor> & { batches: BatchLite[]; classes_this_month: number; students: number };

export function Instructors() {
  const can = useCan();
  const admin = useIsAdmin();
  const lookups = useLookups();
  const [open, setOpen] = useState<string | null>(null);
  const q = useApi<{ items: Item[] }>("/dance/instructors");
  const pay = can("payouts");
  const edit = can("instructors", "edit");
  const head = (
    <PageHead
      title="Instructors"
      sub={`Who teaches what: each instructor's batches, students and classes taught this month${pay ? ", and how they're paid" : ""}.`}
      actions={
        <>
          {pay && (
            <ButtonLink to="/payouts" icon="bank">
              Instructor pay
            </ButtonLink>
          )}
          {edit && (
            <Button variant="primary" icon="plus" onClick={() => setOpen("new")}>
              Add an instructor
            </Button>
          )}
        </>
      }
    />
  );
  const s = lookups.data;
  const payWords = (i: Instructor) => {
    if (!pay) return "";
    const basis = i.pay_basis ?? "default";
    if (basis === "none") return "Not paid per class";
    if (basis === "share") return `${i.share_pct ?? "The usual"}% of the fees for their batches`;
    if (basis === "per_class") return `${i.per_class ? money(i.per_class) : "The usual rate"} a class`;
    return i.per_class ? `${money(i.per_class)} a class` : "Paid as set in Settings, Studio";
  };
  return (
    <>
      {head}
      {admin && (
        <Note tone="neutral" icon="user">
          To give an instructor their own Today, timetable and roll calls, add them in Settings, Team, and choose which instructor they are.{" "}
          <Link to="/settings/team">Open the team</Link>
        </Note>
      )}
      {q.isLoading ? (
        <Loading />
      ) : q.error || !q.data ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : !q.data.items.length ? (
        <Empty icon="users" title="No instructors yet" action={edit ? <Button icon="plus" onClick={() => setOpen("new")}>Add an instructor</Button> : undefined}>
          <p>Add each instructor with the styles they teach. Batches, roll calls and pay all start from them.</p>
        </Empty>
      ) : (
        <ul className="dn-cards">
          {q.data.items.map((i) => (
            <li key={i.id} className="card dn-teacher" data-pad data-left={i.data.status === "left" || undefined}>
              <header className="dn-teacher__head">
                <Avatar name={i.data.name} size={44} />
                <div className="dn-teacher__titles">
                  <h2 className="dn-teacher__name">{i.data.name}</h2>
                  <p className="muted small">{i.data.styles.map((st) => styleName(s, st)).join(", ") || "No styles yet"}</p>
                </div>
                {i.data.status === "left" && <Badge>Left</Badge>}
                {edit && (
                  <Button size="small" variant="quiet" icon="edit" onClick={() => setOpen(i.id)} aria-label={`Edit ${i.data.name}`}>
                    Edit
                  </Button>
                )}
              </header>
              <dl className="dn-teacher__nums">
                <div>
                  <dt>Batches</dt>
                  <dd className="num">{num(i.batches.length)}</dd>
                </div>
                <div>
                  <dt>Students</dt>
                  <dd className="num">{num(i.students)}</dd>
                </div>
                <div>
                  <dt>Classes this month</dt>
                  <dd className="num">{num(i.classes_this_month)}</dd>
                </div>
              </dl>
              {i.batches.length ? (
                <ul className="list">
                  {i.batches.map((b) => (
                    <li key={b.id}>
                      <div className="list__main">
                        <Link to={`/timetable/${b.id}`} className="list__title">
                          {b.name}
                        </Link>
                        <span className="list__sub">{[b.when_label, b.room_name, plural(b.students, "student")].join(" · ")}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted small">No batches yet. Choose them as the instructor when adding a batch.</p>
              )}
              <p className="dn-teacher__foot">
                {i.data.phone && (
                  <a href={`tel:${i.data.phone}`} className="dn-tel">
                    <Icon name="phone" />
                    {phone(i.data.phone)}
                  </a>
                )}
                {payWords(i.data) && <span className="muted small">{payWords(i.data)}</span>}
              </p>
            </li>
          ))}
        </ul>
      )}
      <RecordDialog entity="instructor" id={open && open !== "new" ? open : null} open={!!open} onClose={() => setOpen(null)} canDelete={false} title={open === "new" ? "Add an instructor" : undefined} saveLabel={open === "new" ? "Add the instructor" : undefined} intro={open === "new" ? "The styles they teach and a short bio for the website. Link them to their team member in Settings, Team, so they sign in to their own classes." : undefined} />
    </>
  );
}
