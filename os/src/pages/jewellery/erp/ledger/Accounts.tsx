// Accounts and GST (/accounts): five tabs, each chosen in the address so a
// link opens it (?tab=close, metal, gst, export). The day book of money in
// and out, the day's cash close, the metal ledger in grams, the month's GST
// summary for the accountant, and the files to send them. Owner and
// Accounts only (the page is guarded by "ledger").
import { useId, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { Tabs } from "../../../../components/Tabs.tsx";
import { Icon, type IconName } from "../../../../components/Icons.tsx";
import { PageHead } from "../../../../components/ui.tsx";
import { DayBookTab } from "./DayBook.tsx";
import { CashCloseTab } from "./CashClose.tsx";
import { MetalTab } from "./Metal.tsx";
import { ExportTab, GstTab } from "./Gst.tsx";
import "../../jewellery.css";
import "./ledger.css";

const TABS = ["daybook", "close", "metal", "gst", "export"] as const;
type Tab = (typeof TABS)[number];

export function Accounts() {
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab") as Tab | null;
  const tab: Tab = asked && TABS.includes(asked) ? asked : "daybook";
  return (
    <>
      <PageHead title="Accounts and GST" sub="Money in and out, the day's cash count, metal in grams and the month's GST, worked out from the bills, payments, purchases and job work already recorded. Nothing here is typed in twice." />
      <Tabs
        label="Accounts and GST"
        value={tab}
        onChange={(v) => setParams(v === "daybook" ? {} : { tab: v }, { replace: true })}
        tabs={[
          { id: "daybook", label: "Day book", panel: <DayBookTab /> },
          { id: "close", label: "Cash close", panel: <CashCloseTab /> },
          { id: "metal", label: "Metal", panel: <MetalTab /> },
          { id: "gst", label: "GST", panel: <GstTab /> },
          { id: "export", label: "Export", panel: <ExportTab /> },
        ]}
      />
    </>
  );
}

/** The one line under a tab's title saying what it's for. */
export function TabIntro({ children }: { children: ReactNode }) {
  return <p className="lg-intro">{children}</p>;
}

/** From and to dates, never past today. */
export function RangePicker({ from, to, max, onChange }: { from: string; to: string; max: string; onChange: (from: string, to: string) => void }) {
  const id = useId();
  return (
    <div className="lg-range" role="group" aria-label="Dates">
      <label htmlFor={`${id}-f`} className="lg-range__field">
        <span className="lg-range__label">From</span>
        <input id={`${id}-f`} type="date" value={from} max={to || max} onChange={(e) => e.target.value && onChange(e.target.value, to)} />
      </label>
      <label htmlFor={`${id}-t`} className="lg-range__field">
        <span className="lg-range__label">To</span>
        <input id={`${id}-t`} type="date" value={to} min={from} max={max} onChange={(e) => e.target.value && onChange(from, e.target.value)} />
      </label>
    </div>
  );
}

export function MonthPicker({ value, max, onChange }: { value: string; max: string; onChange: (m: string) => void }) {
  const id = useId();
  return (
    <label htmlFor={`${id}-m`} className="lg-range__field">
      <span className="lg-range__label">Month</span>
      <input id={`${id}-m`} type="month" value={value} max={max} onChange={(e) => e.target.value && onChange(e.target.value)} />
    </label>
  );
}

/** A file to download, with a line saying what it is and when to use it. */
export function Download({ href, icon = "download", children, why }: { href: string; icon?: IconName; children: ReactNode; why: ReactNode }) {
  const id = useId();
  return (
    <div className="explained lg-download">
      <a className="btn" href={href} download aria-describedby={id}>
        <span className="btn__label">
          <Icon name={icon} />
          {children}
        </span>
      </a>
      <p id={id} className="explained__why">
        {why}
      </p>
    </div>
  );
}
