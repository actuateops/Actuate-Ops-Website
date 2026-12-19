// Campaigns and loyalty (/campaigns): figures across the top (customers who
// said yes to offers, campaigns sent and replies this month, points not yet
// used and their value), then two tabs, each with a line on what it's for:
// the campaigns, with suggestions from the studio's own data; and loyalty
// points (?tab=loyalty), with the top balances, the latest changes and
// adjusting a customer's points. Owner and Accounts change things; Sales
// may look.
import { useId, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { money, plural } from "../../../../../shared/format.ts";
import { CAMPAIGN_STATUSES, POINT_KINDS } from "../../../../../shared/products/jewellery/erp.ts";
import { useBoot, useCan, useIsAdmin } from "../../../../app/boot.tsx";
import { post } from "../../../../lib/api.ts";
import { useAction, useApi } from "../../../../lib/data.ts";
import { Dialog } from "../../../../components/Dialog.tsx";
import { Field, RefPicker } from "../../../../components/fields.tsx";
import { Tabs } from "../../../../components/Tabs.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, Explained, Loading, Note, PageHead, Stat, StatGrid, Status, Table, type Column } from "../../../../components/ui.tsx";
import { dayLabel, NumInput } from "../../common.tsx";
import { CampaignDialog, type Draft } from "./CampaignDialog.tsx";
import { AdjustDialog } from "./AdjustDialog.tsx";
import { MODE_LINE, pts, signed, type CampaignRow, type Loyalty, type Summary } from "./types.ts";
import "../../jewellery.css";
import "./marketing.css";

export function CampaignsPage() {
  const can = useCan();
  const admin = useIsAdmin();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "loyalty" ? "loyalty" : "campaigns";
  const q = useApi<Summary>("/jewellery/marketing/summary");
  const [writing, setWriting] = useState<Partial<Draft> | null>(null);
  const edit = can("marketing", "edit");
  return (
    <>
      <PageHead
        title="Campaigns and loyalty"
        sub="WhatsApp campaigns to customers who said yes to offers, and the loyalty points they earn on bills paid in full."
        actions={
          <>
            {edit && tab === "campaigns" && (
              <Button variant="primary" icon="plus" onClick={() => setWriting({})}>
                New campaign
              </Button>
            )}
            {admin && (
              <ButtonLink to="/settings/loyalty" icon="settings">
                Loyalty settings
              </ButtonLink>
            )}
          </>
        }
      />
      {q.isLoading ? <Loading /> : q.error || !q.data ? <ErrorNote error={q.error} retry={() => void q.refetch()} /> : <Figures s={q.data} />}
      <Tabs
        label="Campaigns and loyalty"
        value={tab}
        onChange={(v) => setParams(v === "loyalty" ? { tab: "loyalty" } : {}, { replace: true })}
        tabs={[
          { id: "campaigns", label: "Campaigns", panel: q.data ? <CampaignsTab s={q.data} onWrite={setWriting} /> : null },
          { id: "loyalty", label: "Loyalty", panel: <LoyaltyTab /> },
        ]}
      />
      <CampaignDialog open={writing !== null} onClose={() => setWriting(null)} initial={writing ?? undefined} />
    </>
  );
}

function Figures({ s }: { s: Summary }) {
  const t = s.stats;
  return (
    <StatGrid count={4}>
      <Stat label="Said yes to offers" value={t.said_yes.toLocaleString("en-IN")} detail={`of ${plural(t.customers, "customer")}, with a mobile number and no STOP`} />
      <Stat label="Campaigns sent this month" value={t.sent_this_month} detail={t.sent_this_month ? `${plural(t.messages_this_month, "message")} in all` : "None yet this month"} />
      <Stat label="Replies this month" value={t.replies_this_month} detail={t.sent_this_month ? "Customers who wrote back within 7 days" : "Counted once a campaign is sent"} />
      <Stat label="Points not yet used" value={t.points_outstanding.toLocaleString("en-IN")} detail={t.points_on ? `Worth ${money(t.points_value)} on future bills` : "Points are switched off in Settings"} to="/campaigns?tab=loyalty" />
    </StatGrid>
  );
}

/** The one line under a tab's title saying what it's for. */
function TabIntro({ children }: { children: ReactNode }) {
  return <p className="mk-intro">{children}</p>;
}

function CampaignsTab({ s, onWrite }: { s: Summary; onWrite: (d: Partial<Draft>) => void }) {
  const boot = useBoot();
  const can = useCan();
  const edit = can("marketing", "edit");
  const columns: Column<CampaignRow>[] = [
    {
      key: "name",
      label: "Campaign",
      render: (r) => (
        <span className="mk-two">
          <b>{r.name}</b>
          <span className="muted small">{r.segment_label}</span>
        </span>
      ),
    },
    { key: "status", label: "Status", render: (r) => <Status options={CAMPAIGN_STATUSES} value={r.status} /> },
    { key: "send_on", label: "Sent or sending", render: (r) => <span className="nowrap">{r.send_on ? dayLabel(r.send_on, boot.today) : <span className="muted">Not set</span>}</span> },
    { key: "sent", label: "Sent to", align: "end", render: (r) => (r.status === "sent" ? (r.sent ?? 0).toLocaleString("en-IN") : <span className="muted">–</span>) },
    { key: "replies", label: "Replies", align: "end", render: (r) => (r.status === "sent" ? (r.replies ?? 0).toLocaleString("en-IN") : <span className="muted">–</span>) },
  ];
  return (
    <div className="jw-stack">
      <TabIntro>For telling customers who said yes to offers about new pieces, their occasions and their plans. Each message names the studio and says how to stop offers.</TabIntro>
      <Note tone={s.mode === "shadow" ? "warn" : "info"} icon="send">
        {MODE_LINE[s.mode]}
      </Note>
      {s.suggestions.length > 0 && (
        <Card title="Ideas from your records" sub="Worked out from customers' occasions, savings plans and enquiries. Each reaches only customers who said yes.">
          <ul className="list jw-list">
            {s.suggestions.map((x) => (
              <li key={x.id}>
                <div className="list__main">
                  <span className="list__title">{x.title}</span>
                  <span className="list__sub">{x.detail}</span>
                </div>
                {edit && (
                  <Button size="small" icon="edit" onClick={() => onWrite(x.draft)}>
                    Start a draft
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card title="Campaigns" pad={false}>
        {s.campaigns.length ? (
          <Table rows={s.campaigns} columns={columns} to={(r) => `/campaigns/${r.id}`} caption="Campaigns, latest first" />
        ) : (
          <Empty icon="send" title="No campaigns yet" action={edit ? <Button variant="primary" icon="plus" onClick={() => onWrite({})}>New campaign</Button> : undefined}>
            <p>{edit ? "Write one to customers who said yes to offers. Start from an idea above, or from scratch." : "Campaigns the owner or accounts send show here."}</p>
          </Empty>
        )}
      </Card>
    </div>
  );
}

function LoyaltyTab() {
  const boot = useBoot();
  const can = useCan();
  const admin = useIsAdmin();
  const q = useApi<Loyalty>("/jewellery/marketing/loyalty");
  const [adjusting, setAdjusting] = useState<{ id: string; name: string } | null>(null);
  const edit = can("marketing", "edit");
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorNote error={q.error} retry={() => void q.refetch()} />;
  const d = q.data;
  const s = d.settings;
  return (
    <div className="jw-stack">
      <TabIntro>
        For seeing who has points and changing a balance by hand. Customers earn {s.per_100 === 1 ? "1 point" : `${s.per_100} points`} for each ₹100 of {s.basis === "making" ? "making and stones" : "a bill's value"} before GST when a bill is paid in full, and use them on a bill at {money(s.point_value)} a point, up to {s.max_pct}% of it.
      </TabIntro>
      {!s.on && (
        <Note tone="warn" icon="settings">
          Points are switched off, so none are earned or used. Balances are kept. {admin ? <Link to="/settings/loyalty">Switch them on in Settings, Loyalty</Link> : "The owner can switch them on in Settings."}
        </Note>
      )}
      {edit && (
        <div className="mk-actions">
          <Explained why="Adds points to a customer's balance, or takes some away with a minus sign, with a note saying why. It's kept with who did it.">
            {(db) => (
              <Button icon="edit" aria-describedby={db} onClick={() => setAdjusting({ id: "", name: "" })}>
                Adjust points
              </Button>
            )}
          </Explained>
        </div>
      )}
      <div className="grid-2 mk-loyalty">
        <Card title="Top balances" sub={d.totals.holders ? `${plural(d.totals.holders, "customer")} ${d.totals.holders === 1 ? "has" : "have"} ${pts(d.totals.balance)}, worth ${money(d.totals.value)}.` : undefined}>
          {d.top.length ? (
            <ul className="list jw-list">
              {d.top.map((c) => (
                <li key={c.id}>
                  <div className="list__main">
                    <Link className="list__title" to={`/customers/${c.id}`}>
                      {c.name}
                    </Link>
                    <span className="list__sub">Worth {money(c.value)}</span>
                  </div>
                  <span className="num jw-amt">{c.points.toLocaleString("en-IN")}</span>
                  {edit && (
                    <Button size="small" variant="quiet" icon="edit" aria-label={`Adjust ${c.name}'s points`} onClick={() => setAdjusting({ id: c.id, name: c.name })}>
                      Adjust
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="star" title="No points yet">
              <p>Customers earn points when a bill is paid in full. They show here with their balance.</p>
            </Empty>
          )}
        </Card>
        <Card title="Latest points" sub={`${pts(d.totals.earned)} earned, ${pts(d.totals.used)} used and ${pts(d.totals.expired)} expired in all.`}>
          {d.recent.length ? (
            <ul className="list jw-list">
              {d.recent.map((r) => (
                <li key={r.id}>
                  <div className="list__main">
                    <Link className="list__title" to={`/customers/${r.customer_id}`}>
                      {r.customer_name}
                    </Link>
                    <span className="list__sub">
                      {dayLabel(r.date, boot.today)} · {r.note}
                    </span>
                  </div>
                  <Badge tone={POINT_KINDS.find((k) => k.value === r.kind)?.tone ?? "neutral"}>{r.kind_label}</Badge>
                  <span className="num jw-amt" data-neg={r.points < 0 || undefined}>
                    {signed(r.points)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing yet. Points earned, used, adjusted and expired show here.</p>
          )}
        </Card>
      </div>
      <AdjustDialog who={adjusting} onClose={() => setAdjusting(null)} />
    </div>
  );
}
