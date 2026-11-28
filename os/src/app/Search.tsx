// Search across the product's main records (patients, clients, events…).

import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { formatDate } from "../../shared/dates.ts";
import { useApi } from "../lib/data.ts";
import { Dialog } from "../components/Dialog.tsx";
import { Icon } from "../components/Icons.tsx";
import { Loading } from "../components/ui.tsx";
import { linkTo } from "./links.ts";

interface Result {
  entity: string;
  label: string;
  items: { id: string; title: string; status: string | null; day: string | null; parent_id: string | null }[];
}

export function SearchDialog({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const nav = useNavigate();
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);
  const res = useApi<{ results: Result[] }>(debounced.length >= 2 ? `/search?q=${encodeURIComponent(debounced)}` : null);
  const go = (entity: string, r: Result["items"][number]) => {
    const to = linkTo(entity, r.id, r);
    if (to) {
      onClose();
      nav(to);
    }
  };
  return (
    <Dialog open onClose={onClose} title="Search" size="medium">
      <div className="search">
        <label className="search-box search-box--big">
          <Icon name="search" />
          <span className="sr-only">Search for</span>
          <input autoFocus type="search" value={q} placeholder="A name, phone number, invoice or GSTIN" onChange={(e) => setQ(e.target.value)} />
        </label>
        {debounced.length < 2 ? (
          <p className="muted">Type at least two letters. Press Esc to close.</p>
        ) : res.isLoading ? (
          <Loading label="Searching" />
        ) : !res.data?.results.length ? (
          <p className="muted">Nothing matches "{debounced}".</p>
        ) : (
          res.data.results.map((g) => (
            <section key={g.entity} className="search__group">
              <h3>{g.label}</h3>
              <ul>
                {g.items.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => go(g.entity, r)}>
                      <span>{r.title || "(no name)"}</span>
                      {r.day && <span className="muted">{formatDate(r.day)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </Dialog>
  );
}
