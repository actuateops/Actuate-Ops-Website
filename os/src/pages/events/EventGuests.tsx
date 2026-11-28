// An event's guests: RSVPs so far, invitations on WhatsApp with each
// guest's own pass, importing the list, and the list itself.

import { useId, useMemo, useState } from "react";
import type { Rec } from "../../../shared/schema.ts";
import { optionLabel, optionTone } from "../../../shared/schema.ts";
import { RSVP } from "../../../shared/entities.ts";
import { num, phone, plural } from "../../../shared/format.ts";
import { useCan } from "../../app/boot.tsx";
import { get, post } from "../../lib/api.ts";
import { useAction, useList } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, CopyButton, Empty, ErrorNote, Explained, Loading, SearchBox, Segmented, Table, type Column } from "../../components/ui.tsx";
import { Confirm, LinkBtn, sideLabel, type EventView, type Guest } from "./common.tsx";
import "./events.css";

type Filter = "all" | "yes" | "maybe" | "no" | "invited";
const PAGE = 100;

export function GuestsTab({ view }: { view: EventView }) {
  const e = view.event;
  const can = useCan();
  const toast = useToast();
  const passWhy = useId();
  const canEdit = can("guests", "edit");
  const list = useList<Guest>("guest", { parent: e.id, limit: 2000, sort: "title" });
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [pass, setPass] = useState<{ name: string; link: string } | null>(null);
  const invite = useAction(() => post<{ sent: number; failed: number }>(`/events/events/${e.id}/invite`, {}));

  const guests = useMemo(() => list.data?.items ?? [], [list.data]);
  const of = (s: string) => guests.filter((g) => g.data.status === s);
  const people = (gs: Rec<Guest>[]) => gs.reduce((s, g) => s + (g.data.pax || 1), 0);
  const groups = { yes: of("yes"), maybe: of("maybe"), no: of("no"), invited: of("invited") };
  const toInvite = guests.filter((g) => g.data.phone && g.data.status === "invited").length;
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = guests.filter((g) => (filter === "all" || g.data.status === filter) && (!words.length || words.every((w) => `${g.data.name} ${g.data.phone} ${g.data.room} ${sideLabel(g.data.side)}`.toLowerCase().includes(w))));

  const copyPass = async (g: Rec<Guest>) => {
    const linkP = get<{ link: string }>(`/events/guests/${g.id}/pass`).then((r) => r.link);
    linkP.catch(() => undefined);
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": linkP.then((l) => new Blob([l], { type: "text/plain" })) })]);
      } else {
        await navigator.clipboard.writeText(await linkP);
      }
      toast(`Pass link for ${g.data.name} copied`);
    } catch {
      try {
        setPass({ name: g.data.name, link: await linkP });
      } catch (err) {
        toast(err instanceof Error ? err.message : "Couldn't get the pass link.", "error");
      }
    }
  };

  const columns: Column<Rec<Guest>>[] = [
    { key: "name", label: "Name", render: (g) => g.data.name },
    { key: "phone", label: "Mobile", wide: true, render: (g) => (g.data.phone ? <span className="num">{phone(g.data.phone)}</span> : <span className="muted">No number</span>) },
    { key: "side", label: "Group", wide: true, render: (g) => sideLabel(g.data.side) || <span className="muted">None</span> },
    { key: "pax", label: "People", align: "end", render: (g) => <span className="num">{num(g.data.pax || 1)}</span> },
    {
      key: "rsvp",
      label: "RSVP",
      render: (g) => (
        <Badge tone={optionTone(RSVP, g.data.status)} dot>
          {g.data.status === "invited" ? "Not replied" : optionLabel(RSVP, g.data.status)}
        </Badge>
      ),
    },
    { key: "room", label: "Room", wide: true, render: (g) => g.data.room || <span className="muted">None</span> },
    {
      key: "pass",
      label: "Pass",
      align: "end",
      render: (g) => (
        <Button
          size="small"
          variant="quiet"
          icon="link"
          aria-label={`Copy pass link for ${g.data.name}`}
          aria-describedby={passWhy}
          onClick={(ev) => {
            ev.stopPropagation();
            void copyPass(g);
          }}
        >
          Copy pass link
        </Button>
      ),
    },
  ];

  const total = guests.length;
  const replied = total - groups.invited.length;
  const segments: { key: Filter; label: string; tone: string; items: Rec<Guest>[] }[] = [
    { key: "yes", label: "Coming", tone: "good", items: groups.yes },
    { key: "maybe", label: "Maybe", tone: "warn", items: groups.maybe },
    { key: "no", label: "Not coming", tone: "bad", items: groups.no },
    { key: "invited", label: "Not replied", tone: "neutral", items: groups.invited },
  ];

  return (
    <div className="ev-stack">
      <div className="grid-2">
        <Card title="RSVPs" sub={total ? `${num(replied)} of ${plural(total, "invitation")} answered so far.` : "Replies show here as guests answer their invitations."}>
          {list.isLoading ? (
            <Loading />
          ) : total ? (
            <>
              <div className="ev-rsvp" role="img" aria-label={segments.map((s) => `${s.label}: ${s.items.length}`).join(", ")}>
                {segments.map((s) => (s.items.length ? <span key={s.key} className="ev-rsvp__seg" data-tone={s.tone} style={{ flexGrow: s.items.length }} /> : null))}
              </div>
              <ul className="ev-legend">
                {segments.map((s) => (
                  <li key={s.key}>
                    <span className="ev-legend__dot" data-tone={s.tone} aria-hidden="true" />
                    <span className="ev-legend__label">{s.label}</span>
                    <strong className="num">{num(s.items.length)}</strong>
                    <span className="muted small">{s.key === "no" || s.key === "invited" ? (s.items.length === 1 ? "invitation" : "invitations") : plural(people(s.items), "person", "people")}</span>
                  </li>
                ))}
              </ul>
              {(view.guests.rooms > 0 || view.guests.pickups > 0 || view.guests.checkedIn > 0) && (
                <p className="muted small">{[view.guests.rooms ? `${plural(view.guests.rooms, "guest")} with a room` : "", view.guests.pickups ? `${plural(view.guests.pickups, "pick-up")} needed` : "", view.guests.checkedIn ? `${plural(view.guests.checkedIn, "person", "people")} checked in` : ""].filter(Boolean).join(" · ")}</p>
              )}
            </>
          ) : (
            <p className="muted">No guests yet. Import the list or add guests one by one.</p>
          )}
        </Card>
        {canEdit && (
          <Card title="Invite and import">
            <div className="ev-stack ev-stack--tight">
              <Explained why={toInvite ? `Sends an invitation on WhatsApp to the ${plural(toInvite, "guest")} with a mobile number who haven't replied yet, each with their own pass link. Their replies come back here as RSVPs.` : total ? "Everyone with a mobile number has replied. Guests you add or import later can be invited from here." : "Once there are guests with mobile numbers, this sends each one an invitation with their own pass link."}>
                {(id) => (
                  <Button variant="primary" icon="send" aria-describedby={id} disabled={!toInvite} onClick={() => setInviting(true)}>
                    Send invitations on WhatsApp
                  </Button>
                )}
              </Explained>
              <Explained why="Have the list in Excel or Google Sheets? Bring in names, mobiles, groups and how many people come with each, all at once.">
                {(id) => (
                  <LinkBtn to={`/import/guest?event_id=${e.id}`} icon="upload" describedBy={id}>
                    Import the guest list
                  </LinkBtn>
                )}
              </Explained>
            </div>
          </Card>
        )}
      </div>
      <Card
        title="Guest list"
        sub={canEdit ? "Open a name to change their details, room or RSVP." : undefined}
        pad={false} className="ev-tablecard"
        actions={
          canEdit && (
            <Button size="small" icon="plus" onClick={() => setAdding(true)}>
              Add guest
            </Button>
          )
        }
      >
        <div className="ev-cardbar">
          <SearchBox
            value={q}
            onChange={(v) => {
              setQ(v);
              setShown(PAGE);
            }}
            placeholder="Find a name, number or room"
            label="Find a guest"
          />
          <Segmented<Filter>
            label="Show guests"
            value={filter}
            onChange={(v) => {
              setFilter(v);
              setShown(PAGE);
            }}
            options={[{ value: "all", label: "All", count: total }, ...segments.map((s) => ({ value: s.key, label: s.label, count: s.items.length }))]}
          />
          <p id={passWhy} className="explained__why">
            Copy a guest's pass link to send it yourself, for example to a family member's number. The pass carries their QR code for check-in.
          </p>
        </div>
        {list.isLoading ? (
          <div className="ev-pad">
            <Loading />
          </div>
        ) : list.error ? (
          <div className="ev-pad">
            <ErrorNote error={list.error} retry={() => void list.refetch()} />
          </div>
        ) : (
          <>
            <Table
              rows={filtered.slice(0, shown)}
              columns={columns}
              onOpen={canEdit ? (g) => setOpen(g.id) : undefined}
              caption="Guests"
              empty={
                words.length || filter !== "all" ? (
                  <Empty icon="search" title="No guests match">
                    <p>Try another name or show all guests.</p>
                  </Empty>
                ) : (
                  <Empty icon="users" title="No guests yet">
                    <p>{canEdit ? "Import the guest list from Excel, or add guests one by one." : "Guests added to this event show here."}</p>
                  </Empty>
                )
              }
            />
            {filtered.length > shown && (
              <div className="ev-pad ev-row ev-row--center">
                <Button onClick={() => setShown(filtered.length)}>Show all {num(filtered.length)} guests</Button>
              </div>
            )}
            {(list.data?.total ?? 0) > guests.length && <p className="muted small ev-pad">Showing the first {num(guests.length)} of {num(list.data?.total ?? 0)} guests. Search to find the rest.</p>}
          </>
        )}
      </Card>
      <Confirm
        open={inviting}
        onClose={() => setInviting(false)}
        title={`Send ${plural(toInvite, "invitation")}?`}
        confirmLabel="Send invitations on WhatsApp"
        busy={invite.isPending}
        onConfirm={async () => {
          try {
            const r = await invite.mutateAsync(undefined);
            toast(`${plural(r.sent, "invitation")} sent${r.failed ? `; ${num(r.failed)} couldn't be sent` : ""}`, r.failed && !r.sent ? "error" : "info");
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't send the invitations.", "error");
          }
          setInviting(false);
        }}
      >
        <p>
          Each guest with a mobile number who hasn't replied gets the invitation to {e.data.name} on WhatsApp, with their own pass link. Anyone who had one before and hasn't replied gets it again.
        </p>
      </Confirm>
      <Dialog open={!!pass} onClose={() => setPass(null)} title={`Pass link for ${pass?.name ?? ""}`} description="Copy it and send it however you like. It opens their pass with the QR code for check-in." size="small">
        {pass && (
          <div className="dialog__body">
            <div className="ev-linkbar ev-linkbar--boxed">
              <span className="ev-linkbar__url">{pass.link.replace(/^https?:\/\//, "")}</span>
              <CopyButton value={pass.link} label="Copy the pass link" />
            </div>
            <div className="dialog__actions">
              <LinkBtn to={pass.link} external icon="qr">
                Open the pass
              </LinkBtn>
              <Button variant="primary" onClick={() => setPass(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
      <RecordDialog entity="guest" open={adding} onClose={() => setAdding(false)} initial={{ event_id: e.id }} exclude={["event_id"]} title="Add a guest" saveLabel="Add the guest" />
      <RecordDialog entity="guest" id={open} open={!!open} onClose={() => setOpen(null)} exclude={["event_id"]} title="Change this guest" />
    </div>
  );
}
