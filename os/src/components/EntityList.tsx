// A searchable, filterable list of any entity: its list columns, status
// filter and paging, with rows that open the record.

import { useState, type ReactNode } from "react";
import type { FieldDef, Rec } from "../../shared/schema.ts";
import { entity as entityDef } from "../../shared/entities.ts";
import { useList, useUserName, type Params } from "../lib/data.ts";
import { showValue } from "../lib/show.tsx";
import { useBoot, useCan } from "../app/boot.tsx";
import { Empty, ErrorNote, Loading, Pager, SearchBox, Segmented, Table, Toolbar, type Column } from "./ui.tsx";

export function EntityList<T = Record<string, unknown>>({
  entity,
  params = {},
  columns,
  to,
  onOpen,
  searchable = true,
  statusFilter = true,
  defaultStatus = "",
  empty,
  limit = 50,
  toolbar,
  hide = [],
}: {
  entity: string;
  params?: Params;
  columns?: Column<Rec<T>>[];
  to?: (r: Rec<T>) => string;
  onOpen?: (r: Rec<T>) => void;
  searchable?: boolean;
  statusFilter?: boolean;
  defaultStatus?: string;
  empty?: ReactNode;
  limit?: number;
  toolbar?: ReactNode;
  hide?: string[];
}) {
  const def = entityDef(entity)!;
  const boot = useBoot();
  const userName = useUserName();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(defaultStatus);
  const [offset, setOffset] = useState(0);
  const list = useList<T>(entity, { ...params, q, status: status || params.status, limit, offset });
  const can = useCan();
  const fieldCols: Column<Rec<T>>[] = def.fields
    .filter((f) => f.list && !hide.includes(f.key) && (!f.module || can(f.module)))
    .map((f: FieldDef, i) => ({
      key: f.key,
      label: f.label,
      align: f.type === "money" || f.type === "number" ? ("end" as const) : undefined,
      wide: i > 2 && f.key !== "status",
      render: (r: Rec<T>) => showValue(f, (r.data as Record<string, unknown>)[f.key], userName, boot.today),
    }));
  const cols = columns ?? fieldCols;
  return (
    <div className="entity-list">
      {(searchable || (statusFilter && def.statuses) || toolbar) && (
        <Toolbar>
          {searchable && (
            <SearchBox
              value={q}
              onChange={(v) => {
                setQ(v);
                setOffset(0);
              }}
              placeholder={`Search ${def.plural.toLowerCase()}`}
            />
          )}
          {statusFilter && def.statuses && (
            <Segmented
              label="Show"
              value={status}
              onChange={(v) => {
                setStatus(v);
                setOffset(0);
              }}
              options={[{ value: "", label: "All" }, ...def.statuses.map((s) => ({ value: s.value, label: s.label }))]}
            />
          )}
          {toolbar}
        </Toolbar>
      )}
      {list.isLoading ? (
        <Loading />
      ) : list.error ? (
        <ErrorNote error={list.error} retry={() => void list.refetch()} />
      ) : (
        <>
          <Table
            rows={list.data!.items}
            columns={cols}
            to={to}
            onOpen={onOpen}
            caption={def.plural}
            empty={
              q || status ? (
                <Empty icon="search" title={`No ${def.plural.toLowerCase()} match`}>
                  <p>Try another search{status ? " or show all" : ""}.</p>
                </Empty>
              ) : (
                (empty ?? <Empty title={`No ${def.plural.toLowerCase()} yet`} />)
              )
            }
          />
          <Pager total={list.data!.total} limit={limit} offset={offset} onChange={setOffset} />
        </>
      )}
    </div>
  );
}
