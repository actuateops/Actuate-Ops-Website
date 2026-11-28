// A field's value as people read it: money in rupees, dates as "3 Dec",
// statuses in their colour, staff by name.

import type { ReactNode } from "react";
import type { FieldDef } from "../../shared/schema.ts";
import { optionLabel } from "../../shared/schema.ts";
import { money, phone } from "../../shared/format.ts";
import { formatDate, formatTime } from "../../shared/dates.ts";
import { Badge, Status } from "../components/ui.tsx";

export function showValue(f: FieldDef, v: unknown, userName: (id: string) => string, today?: string): ReactNode {
  if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) return <span className="muted">–</span>;
  switch (f.type) {
    case "money":
      return <span className="num">{money(v as number)}</span>;
    case "percent":
      return `${v}%`;
    case "number":
      return <span className="num">{Number(v).toLocaleString("en-IN")}</span>;
    case "date":
      return formatDate(String(v), { noYear: !!today && String(v).slice(0, 4) === today.slice(0, 4) });
    case "datetime":
      return `${formatDate(String(v).slice(0, 10), { noYear: !!today && String(v).slice(0, 4) === today.slice(0, 4) })}, ${formatTime(String(v))}`;
    case "time":
      return formatTime(String(v));
    case "select":
      return f.key === "status" ? <Status options={f.options} value={v} /> : optionLabel(f.options, v);
    case "multiselect":
      return (v as string[]).map((x) => optionLabel(f.options, x)).join(", ");
    case "tags":
      return (v as string[]).map((t) => (
        <Badge key={t} tone="neutral">
          {t}
        </Badge>
      ));
    case "boolean":
      return v ? "Yes" : "No";
    case "user":
      return userName(String(v)) || <span className="muted">–</span>;
    case "phone":
      return phone(String(v));
    case "items":
      return `${(v as unknown[]).length} ${(v as unknown[]).length === 1 ? "row" : "rows"}`;
    case "colour":
      return (
        <span className="swatch-text">
          <span className="swatch" style={{ background: String(v) }} aria-hidden="true" />
          {String(v)}
        </span>
      );
    default:
      return String(v);
  }
}
