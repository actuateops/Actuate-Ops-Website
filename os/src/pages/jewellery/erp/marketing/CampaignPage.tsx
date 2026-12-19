// One campaign (/campaigns/:id): who gets it, with the live count and five
// names; the message exactly as it goes out, on a phone; when it's sent.
// The main actions at the top: "Send to N customers now" (with a
// confirmation saying what happens under the workflow's mode) or "Schedule
// for <day>". Once sent: how many it went to and who replied, each with a
// link to the conversation.
import { useEffect, useId, useState } from "react";
import { Link, useParams } from "react-router";
import { plural } from "../../../../../shared/format.ts";
import { CAMPAIGN_STATUSES } from "../../../../../shared/products/jewellery/erp.ts";
import { useBoot, useCan } from "../../../../app/boot.tsx";
import { post } from "../../../../lib/api.ts";
import { useAction, useApi } from "../../../../lib/data.ts";
import { ConfirmDialog, Dialog } from "../../../../components/Dialog.tsx";
import { Field } from "../../../../components/fields.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Button, Card, ErrorNote, KeyValues, Loading, More, Note, PageHead, Stat, StatGrid, Status } from "../../../../components/ui.tsx";
import { dayLabel } from "../../common.tsx";
import { CampaignDialog } from "./CampaignDialog.tsx";
import { PhonePreview } from "./PhonePreview.tsx";
import { MODE_LINE, whenAt, type CampaignView } from "./types.ts";
import "../../jewellery.css";
import "./marketing.css";

const back = { to: "/campaigns", label: "Campaigns" };

export function CampaignPage() {
  const { id = "" } = useParams();
  const q = useApi<CampaignView>(`/jewellery/marketing/campaigns/${id}`);
  if (q.isLoading)
    return (
      <>
        <PageHead title="Campaign" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Campaign" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <CampaignBody key={id} v={q.data} />;
}

type Open = "send" | "schedule" | "edit" | "copy" | "cancel" | null;

function CampaignBody({ v }: { v: CampaignView }) {
  const boot = useBoot();
  const can = useCan();
  const toast = useToast();
  const c = v.campaign;
  const d = c.data;
  const [open, setOpen] = useState<Open>(null);
  const edit = can("marketing", "edit");
  const live = d.status === "draft" || d.status === "scheduled";
  const n = v.preview?.count ?? 0;
  const send = useAction(() => post<{ said: string }>(`/jewellery/marketing/campaigns/${c.id}/send`, { count: n }));
  const unschedule = useAction(() => post(`/jewellery/marketing/campaigns/${c.id}/unschedule`));
  const cancel = useAction(() => post(`/jewellery/marketing/campaigns/${c.id}/cancel`));
  const fail = (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't do that.", "error");
  const shadow = v.mode === "shadow";
  return (
    <>
      <PageHead
        back={back}
        title={d.name}
        sub={
          <span className="jw-headsub">
            <Status options={CAMPAIGN_STATUSES} value={d.status} />
            <span>{v.segment_label}</span>
            {d.status === "scheduled" && d.send_on && <span>Goes {dayLabel(d.send_on, boot.today)} at 10 am</span>}
            {d.status === "sent" && d.send_on && <span>Sent {dayLabel(d.send_on, boot.today)}</span>}
          </span>
        }
        actions={
          edit &&
          (live ? (
            <>
              <Button variant="primary" icon="send" disabled={!n || shadow} onClick={() => setOpen("send")}>
                {`Send to ${plural(n, "customer")} now`}
              </Button>
              <Button icon="calendar" disabled={shadow} onClick={() => setOpen("schedule")}>
                {d.status === "scheduled" ? "Change the day" : "Schedule it"}
              </Button>
              <Button variant="quiet" icon="edit" onClick={() => setOpen("edit")}>
                Change it
              </Button>
            </>
          ) : (
            <Button icon="plus" onClick={() => setOpen("copy")}>
              Make a new draft from it
            </Button>
          ))
        }
      />
      {live && edit && <Note tone={shadow ? "warn" : "info"} icon="send">{MODE_LINE[v.mode]}</Note>}
      {live && edit && !n && <Note tone="warn" icon="users">Nobody in this group can get it now: no one has said yes to offers with a mobile number, or they replied STOP. Choose another group with Change it.</Note>}
      {d.status === "sent" && d.mode === "assisted" && (
        <Note tone="info" icon="inbox">
          It was made as one batch in <Link to="/queue">Needs a person</Link>; the messages went when someone approved it there.
        </Note>
      )}
      <div className="grid-3 mk-campaign">
        <div className="jw-stack">
          {d.status === "sent" && (
            <Card title="How it went" sub={`Replies are messages from these customers within 7 days of sending.`}>
              <StatGrid count={2}>
                <Stat label="Sent to" value={(d.sent ?? 0).toLocaleString("en-IN")} detail={d.sent === 1 ? "customer" : "customers who said yes"} />
                <Stat label="Replied" value={v.replies.length.toLocaleString("en-IN")} detail={d.sent ? `${Math.round((v.replies.length / d.sent) * 100)}% of them` : undefined} />
              </StatGrid>
              {v.replies.length > 0 ? (
                <ul className="list jw-list jw-gap-top">
                  {v.replies.map((r) => (
                    <li key={r.conversation_id}>
                      <div className="list__main">
                        {can("messages") ? (
                          <Link className="list__title" to={`/messages/${r.conversation_id}`}>
                            {r.name || r.phone}
                          </Link>
                        ) : (
                          <span className="list__title">{r.name || r.phone}</span>
                        )}
                        <span className="list__sub mk-clamp">
                          {whenAt(r.at)} · {r.text}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted jw-gap-top">No replies yet. They show here as customers write back.</p>
              )}
            </Card>
          )}
          <Card title="The message" sub={live ? "Exactly what goes out, with the studio's name and the line on how to stop offers." : "What went out."}>
            {v.preview ? <PhonePreview text={v.preview.text} to={v.preview.to} template={v.preview.template} note={d.link === "me" ? "Each customer's link opens their own page." : undefined} /> : <p className="muted">{d.text}</p>}
          </Card>
        </div>
        <aside className="jw-stack" aria-label="About the campaign">
          <Card title="Who gets it">
            {live && v.preview ? (
              <>
                <p className="mk-reach">
                  <strong>{plural(v.preview.count, "customer")}</strong> now{v.preview.sample.length ? `, including ${v.preview.sample.join(", ")}` : ""}.
                </p>
                <p className="muted small">{v.segment_label}. Only customers who said yes to offers, with a mobile number, and not anyone who replied STOP. The count is worked out again when it goes.</p>
                {v.preview.left_out > 0 && <p className="muted small jw-gap-top">{plural(v.preview.left_out, "other customer")} in this group {v.preview.left_out === 1 ? "is" : "are"} left out.</p>}
              </>
            ) : (
              <p>{v.segment_label}</p>
            )}
          </Card>
          <Card title="Details">
            <KeyValues
              items={[
                ["Link", v.link_label],
                ["Send on", d.send_on ? `${dayLabel(d.send_on, boot.today)}${d.status === "scheduled" ? ", 10 am" : ""}` : <span className="muted">Not scheduled</span>],
                ["Sent by", v.sent_by_name || <span className="muted">Nobody yet</span>],
              ]}
            />
            {live && edit && (
              <More label="More actions">
                <div className="mk-actions">
                  {d.status === "scheduled" && (
                    <Button size="small" busy={unschedule.isPending} onClick={() => void unschedule.mutateAsync(undefined).then(() => toast("Back to a draft: it won't go on its own"), fail)}>
                      Move back to a draft
                    </Button>
                  )}
                  <Button size="small" variant="quiet" icon="trash" onClick={() => setOpen("cancel")}>
                    Cancel the campaign
                  </Button>
                </div>
                <p className="muted small">Cancelling keeps it in the list, marked cancelled. Nothing goes.</p>
              </More>
            )}
          </Card>
        </aside>
      </div>
      <ConfirmDialog
        open={open === "send"}
        onClose={() => setOpen(null)}
        title={`Send to ${plural(n, "customer")} now?`}
        body={
          <>
            <p>
              "{d.name}" goes on WhatsApp to {plural(n, "customer")} in {v.segment_label.toLowerCase()} who said yes to offers. It can't be taken back once it's gone.
            </p>
            <p className="muted">{v.mode === "auto" ? "It goes straight away." : "The messages are made as one batch in Needs a person, and go when someone approves it there."}</p>
          </>
        }
        confirmLabel={`Send to ${plural(n, "customer")}`}
        cancelLabel="Not yet"
        busy={send.isPending}
        onConfirm={() => void send.mutateAsync(undefined).then((r) => (toast(r.said), setOpen(null)), (e: unknown) => (fail(e), setOpen(null)))}
      />
      <ConfirmDialog
        open={open === "cancel"}
        onClose={() => setOpen(null)}
        title="Cancel this campaign?"
        body={<p>It won't be sent. It stays in the list, marked cancelled.</p>}
        confirmLabel="Cancel the campaign"
        cancelLabel="Keep it"
        danger
        busy={cancel.isPending}
        onConfirm={() => void cancel.mutateAsync(undefined).then(() => (toast("Campaign cancelled"), setOpen(null)), (e: unknown) => (fail(e), setOpen(null)))}
      />
      <ScheduleDialog open={open === "schedule"} onClose={() => setOpen(null)} id={c.id} current={d.send_on} count={n} />
      <CampaignDialog open={open === "edit"} onClose={() => setOpen(null)} id={c.id} initial={{ name: d.name, segment: d.segment, text: d.text, link: d.link }} />
      <CampaignDialog open={open === "copy"} onClose={() => setOpen(null)} initial={{ name: `${d.name} (again)`.slice(0, 120), segment: d.segment, text: d.text, link: d.link }} />
    </>
  );
}

function ScheduleDialog({ open, onClose, id, current, count }: { open: boolean; onClose: () => void; id: string; current: string; count: number }) {
  const boot = useBoot();
  const base = useId();
  const toast = useToast();
  const [day, setDay] = useState("");
  const [error, setError] = useState<string | null>(null);
  const tomorrow = new Date(Date.parse(`${boot.today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  useEffect(() => {
    if (open) {
      setDay(current && current > boot.today ? current : tomorrow);
      setError(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useAction(() => post(`/jewellery/marketing/campaigns/${id}/schedule`, { send_on: day }));
  return (
    <Dialog open={open} onClose={onClose} title="Schedule the campaign" description="It goes at 10 am on the day you choose, to everyone in the group who has said yes by then." size="small">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          try {
            await save.mutateAsync(undefined);
            toast(`Scheduled for ${dayLabel(day, boot.today)} at 10 am`);
            onClose();
          } catch (x) {
            setError(x instanceof Error ? x.message : "Couldn't schedule it.");
          }
        }}
      >
        <Field label="Day" id={`${base}-d`} required hint={`About ${plural(count, "customer")} today; it's worked out again on the day.`}>
          <input id={`${base}-d`} type="date" min={boot.today} value={day} onChange={(e) => setDay(e.target.value)} required />
        </Field>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending} disabled={!day}>
            {day ? `Schedule for ${dayLabel(day, boot.today)}` : "Schedule it"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
