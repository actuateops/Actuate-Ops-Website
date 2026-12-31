// A board's toolbar: the main action first (New item, in the brand
// colour), then search, a person filter, a status filter and Hide done.
// Each part shows only when its props are given.
import type { ReactNode } from "react";
import { Icon } from "../../../components/Icons.tsx";
import { Button } from "../../../components/ui.tsx";
import type { StatusOption } from "./logic.ts";
import type { Person } from "./PeopleCell.tsx";
export function Toolbar({ onNew, newLabel = "New item", search, onSearch, searchLabel = "Search this board", people, person, onPerson, statuses, status, onStatus, hideDone, onHideDone, children }: { onNew?: () => void; newLabel?: string; search?: string; onSearch?: (q: string) => void; searchLabel?: string; people?: readonly Person[]; person?: string; onPerson?: (id: string) => void; statuses?: readonly StatusOption[]; status?: string; onStatus?: (value: string) => void; hideDone?: boolean; onHideDone?: (hide: boolean) => void; children?: ReactNode }) {
  return (
    <div className="st-toolbar" role="group" aria-label="Board tools">
      {onNew && (
        <Button variant="primary" icon="plus" onClick={onNew}>
          {newLabel}
        </Button>
      )}
      {onSearch && (
        <label className="st-toolbar__search">
          <Icon name="search" />
          <span className="sr-only">{searchLabel}</span>
          <input type="search" value={search ?? ""} placeholder="Search" onChange={(e) => onSearch(e.target.value)} />
        </label>
      )}
      {people && onPerson && (
        <label className="st-toolbar__select">
          <Icon name="user" />
          <span className="sr-only">Show the work of</span>
          <select value={person ?? ""} onChange={(e) => onPerson(e.target.value)}>
            <option value="">Everyone</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {statuses && onStatus && (
        <label className="st-toolbar__select">
          <Icon name="filter" />
          <span className="sr-only">Show the status</span>
          <select value={status ?? ""} onChange={(e) => onStatus(e.target.value)}>
            <option value="">Every status</option>
            {statuses.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {onHideDone && (
        <button type="button" className="st-toolbar__toggle" aria-pressed={!!hideDone} onClick={() => onHideDone(!hideDone)}>
          <Icon name={hideDone ? "eye" : "check"} />
          {hideDone ? "Show done" : "Hide done"}
        </button>
      )}
      {children}
    </div>
  );
}
