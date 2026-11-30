// Someone's own page (/p/me/<token>), opened from the link sent to their
// WhatsApp: the site's frame, a greeting, the body from their product's
// entry (or the shared widgets), and the assistant answering from their own
// records only. A wrong or expired link gets a friendly page that sends a
// new one.

import { formatDate } from "../../../shared/dates.ts";
import { ApiError } from "../api.ts";
import { Icon } from "../icons.tsx";
import { Tag } from "../kit.tsx";
import type { MeData, Screen, ScreenHead } from "../registry.ts";
import { FindUsWidget, MeLinkWidget } from "../widgets.tsx";
import { GENERIC_ME, MeGrid } from "./widgets.tsx";

export function meHead(me: MeData): ScreenHead {
  const sameYear = me.page.expires.slice(0, 4) === me.site.today.slice(0, 4);
  return {
    kicker: (
      <>
        <Icon name="lock" className="i--xs" />
        <span>Your private page, opened from WhatsApp</span>
      </>
    ),
    title: `Hello ${me.page.first_name}`,
    end: <Tag icon="clock">Link works until {formatDate(me.page.expires, { noYear: sameYear })}</Tag>,
  };
}

/** The page's body: the product's, or the shared widgets. */
export function MePage({ me }: { me: MeData }) {
  const Body = me.product.me.body;
  if (Body) return <Body {...me} />;
  return <MeGrid x={me} widgets={GENERIC_ME} />;
}

/** A link that doesn't open a page: expired (410), wrong (404), or the server can't be reached. */
export function meProblemScreen(error: unknown): Screen {
  const status = error instanceof ApiError ? error.status : 0;
  const head: ScreenHead =
    status === 410
      ? { title: "This link has expired", lede: "Links to your page work for 30 days. Ask for a new one below: it arrives on your WhatsApp in a moment." }
      : status === 404
        ? { title: "This link doesn't work", lede: "It may be incomplete, or a newer link may have replaced it. Ask for a new one below." }
        : { title: "Can't open your page right now", lede: "Check your connection and reload the page, or ask for a new link below." };
  return {
    path: "",
    nav: "me",
    grid: "flow",
    head: () => head,
    widgets: [MeLinkWidget({ span: 7 }), FindUsWidget({ span: 5, rows: 1, id: "contact" })],
  };
}
