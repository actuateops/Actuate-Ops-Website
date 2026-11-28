// One notice: who it's from, the reply date and demand, a summary with next
// steps (made by AI, or by the built-in rules when AI is off), the text
// itself, and where the reply stands. A person always writes the reply.

import { useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { ApiError, patch, post } from "../../lib/api.ts";
import { useRec } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { Icon } from "../../components/Icons.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, ButtonLink, Card, Empty, ErrorNote, KeyValues, Loading, PageHead, Segmented, Status } from "../../components/ui.tsx";
import { DaysLeft, Who, labelOf, shortDate, stampText, statusesOf, useRun, type Notice, type Task } from "./common.tsx";

export function NoticePage() {
  const { id = "" } = useParams();
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const edit = can("notices", "edit");
  const q = useRec<Notice>("notice", id);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const { run, busy } = useRun();
  const howId = useId();
  const back = { to: "/notices", label: "Notices" };

  if (q.isLoading)
    return (
      <>
        <PageHead title="Notice" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Notice" back={back} />
        {q.error instanceof ApiError && q.error.status === 404 ? (
          <Empty icon="alert" title="This notice isn't here any more" action={<ButtonLink to="/notices">All notices</ButtonLink>}>
            <p>It may have been deleted. Every other notice is in the list.</p>
          </Empty>
        ) : (
          <ErrorNote error={q.error} retry={() => void q.refetch()} />
        )}
      </>
    );

  const n = q.data;
  const x = n.data;
  const s = x.summary;
  const statuses = statusesOf("notice");
  const open = x.status === "open" || x.status === "drafting";

  const summarise = () => run("summarise", () => post<Rec<Notice>>(`/ca/notices/${n.id}/summarise`), "Summary made from the notice text");
  const makeTask = async () => {
    const r = await run("task", () =>
      post<Rec<Task>>("/r/task", {
        title: `Reply to ${x.form || "the notice"}${x.ref_no ? ` (${x.ref_no})` : ""}`,
        parent_entity: "client",
        parent_id: x.client_id,
        due: x.due_on || undefined,
        assignee: x.assignee || boot.me?.id || "",
        details: s?.summary ?? "",
        checklist: (s?.actions ?? []).map((a) => ({ text: a, done: false })),
      }),
    );
    if (r) toast("Task added to Work for the reply", "info", { label: "Open Work", run: () => nav("/work") });
  };
  const setStatus = async (v: string) => {
    if (v === x.status) return;
    setPending(v);
    await run("status", () => patch(`/r/notice/${n.id}`, { status: v }), `Notice marked ${statuses.find((o) => o.value === v)?.label.toLowerCase() ?? v}`);
    setPending(null);
  };
  const madeBy = s ? (s.by === "rules" || !s.by ? "the built-in rules" : s.by) : "";
  // Dates in the summary as people write them: "2026-12-05" becomes "5 Dec 2026".
  const pretty = (t: string) => t.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (m) => formatDate(m));

  return (
    <>
      <PageHead
        back={back}
        title={
          <>
            {x.form || "Notice"} <Status options={statuses} value={pending ?? x.status} />
          </>
        }
        sub={
          <>
            <Link to={`/clients/${x.client_id}`}>{x.client_name}</Link>. {labelOf("notice", "authority", x.authority)}
            {x.ref_no ? `, reference ${x.ref_no}` : ""}.
          </>
        }
        actions={
          <>
            {edit && (
              <Button variant={s ? "secondary" : "primary"} icon="sparkles" busy={busy("summarise")} disabled={!x.text?.trim()} title={x.text?.trim() ? undefined : "Paste the notice text first"} aria-describedby={howId} onClick={() => void summarise()}>
                Summarise
              </Button>
            )}
            {can("work", "edit") && (
              <Button icon="checklist" busy={busy("task")} onClick={() => void makeTask()}>
                Create a task for the reply
              </Button>
            )}
            {edit && (
              <Button icon="edit" onClick={() => setEditing(true)}>
                Edit notice
              </Button>
            )}
          </>
        }
      />

      <div className="grid-3">
        <div className="ca-stack">
          <Card title="Summary" sub={s ? `Made by ${madeBy}${s.at ? ` on ${stampText(s.at, boot.tz)}` : ""}.` : "Not summarised yet."}>
            {s?.summary ? (
              <div className="ca-summary">
                <p className="ca-summary__lead">{pretty(s.summary)}</p>
                {!!s.actions?.length && (
                  <>
                    <h3>Next steps</h3>
                    <ol className="ca-steps">
                      {s.actions.map((a, i) => (
                        <li key={i}>{pretty(a)}</li>
                      ))}
                    </ol>
                  </>
                )}
              </div>
            ) : (
              <Empty icon="sparkles" title="No summary yet">
                <p>{x.text?.trim() ? "Summarise reads the notice text and picks out the demand, the reply date and the next steps." : "Paste the notice text with Edit notice, then summarise it."}</p>
              </Empty>
            )}
            <p className="ca-provenance" id={howId}>
              <Icon name={boot.ai.live ? "sparkles" : "help"} />
              <span>{boot.ai.live ? "AI reads the text. Check the demand and dates against the notice before relying on them." : "AI is off on this install, so the built-in rules make the summary from the form, amounts and dates in the text."}</span>
            </p>
          </Card>
          <Card title="Notice text" sub={x.issued_on ? `Issued ${formatDate(x.issued_on)}.` : undefined}>
            {x.text?.trim() ? (
              <p className="ca-text">{x.text}</p>
            ) : (
              <Empty icon="file" title="No text yet">
                <p>{edit ? "Paste the notice's text with Edit notice to keep it here and summarise it." : "Someone handling notices can paste its text here."}</p>
              </Empty>
            )}
          </Card>
        </div>
        <div className="ca-stack">
          <Card title="Details">
            <KeyValues
              items={[
                ["Client", <Link key="c" to={`/clients/${x.client_id}`}>{x.client_name}</Link>],
                ["From", labelOf("notice", "authority", x.authority)],
                ["Notice", x.form],
                ["Reference no.", x.ref_no ? <span className="ca-code">{x.ref_no}</span> : null],
                ["Period", x.period],
                ["Issued", x.issued_on ? formatDate(x.issued_on) : null],
                [
                  "Reply by",
                  x.due_on ? (
                    <>
                      {shortDate(x.due_on, boot.today)} {open && <DaysLeft date={x.due_on} today={boot.today} within={7} />}
                    </>
                  ) : (
                    <span className="muted">Not set</span>
                  ),
                ],
                ["Demand", x.demand ? <span className="num">{money(x.demand)}</span> : <span className="muted">None stated</span>],
                ["Who", <Who key="w" id={x.assignee} />],
                ["Notes", x.notes ? <span className="ca-text">{x.notes}</span> : null],
              ]}
            />
          </Card>
          <Card title="Where the reply stands">
            {edit ? <Segmented label="Status of the reply" value={pending ?? x.status} onChange={(v) => void setStatus(v)} options={statuses.map((o) => ({ value: o.value, label: o.label }))} /> : <Status options={statuses} value={x.status} />}
          </Card>
        </div>
      </div>

      <RecordDialog<Notice> entity="notice" id={n.id} open={editing} onClose={() => setEditing(false)} title="Edit notice" />
    </>
  );
}
