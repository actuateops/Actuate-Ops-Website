// Catalogue writing in the app (worker/products/jewellery/erp/writing.ts):
// the piece page's "Write the description" panel and "Similar pieces", the
// catalogue's "Pieces without a description" with a review list that saves
// one draft at a time, and Reports' "What the stock says". Drafts are only
// drafts: nothing reaches the piece, the website or Instagram until a
// person presses "Save to the piece" (or copies the caption).

import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { plural } from "../../../../../shared/format.ts";
import { useCan } from "../../../../app/boot.tsx";
import { post } from "../../../../lib/api.ts";
import { useApi, useRefresh } from "../../../../lib/data.ts";
import { Dialog } from "../../../../components/Dialog.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Explained, Loading, Note, Progress } from "../../../../components/ui.tsx";
import { PieceImage } from "../../art.tsx";
import "../../jewellery.css";
import "./writing.css";

export interface DraftView {
  piece_id: string;
  attempt: number;
  website: { text: string; words: number };
  caption: { text: string; hashtags: string[]; full: string };
  hindi: { text: string };
  source: "rules" | "model";
  source_label: string;
  note: string | null;
  uses: string;
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

async function copy(text: string, toast: ReturnType<typeof useToast>, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} copied`);
  } catch {
    toast("Couldn't copy. Select the text and copy it instead.", "error");
  }
}

/** The three drafts for one piece, the description editable before it's saved. */
function Drafts({ d, text, setText, busy, onSave, onAgain, saveLabel = "Save to the piece", extra }: { d: DraftView; text: string; setText: (v: string) => void; busy: "save" | "again" | null; onSave: () => void; onAgain: () => void; saveLabel?: string; extra?: ReactNode }) {
  const id = useId();
  const toast = useToast();
  const n = words(text);
  return (
    <div className="jw-stack wr-drafts">
      <p className="wr-source">
        <Badge tone={d.source === "model" ? "brand" : "neutral"}>{d.source_label}</Badge>
        {d.attempt > 0 && <span className="muted small">Draft {d.attempt + 1}</span>}
      </p>
      {d.note && <Note tone="warn">{d.note}</Note>}
      <div className="field">
        <label className="field__label" htmlFor={`${id}-web`}>
          Website description
        </label>
        <textarea id={`${id}-web`} rows={6} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} aria-describedby={`${id}-web-n`} />
        <p className="field__hint" id={`${id}-web-n`}>
          {plural(n, "word")}. Change anything before you save; it shows on the piece's page and the website.
        </p>
      </div>
      <div className="jw-actions">
        <Button variant="primary" icon="check" busy={busy === "save"} disabled={busy === "again"} onClick={onSave}>
          {saveLabel}
        </Button>
        <Button icon="refresh" busy={busy === "again"} disabled={busy === "save"} onClick={onAgain}>
          Write again
        </Button>
        {extra}
      </div>
      <section className="wr-block" aria-labelledby={`${id}-cap`}>
        <h4 id={`${id}-cap`} className="jw-label">
          Instagram caption
        </h4>
        <p className="wr-text">{d.caption.text}</p>
        <p className="wr-tags">{d.caption.hashtags.join(" ")}</p>
        <Explained why="Copies the caption and its hashtags to paste into Instagram. It isn't kept on the piece.">
          {(why) => (
            <Button size="small" icon="copy" aria-describedby={why} onClick={() => void copy(d.caption.full, toast, "The caption")}>
              Copy the caption
            </Button>
          )}
        </Explained>
      </section>
      <section className="wr-block" aria-labelledby={`${id}-hi`}>
        <h4 id={`${id}-hi`} className="jw-label">
          In Hindi
        </h4>
        <p className="wr-text" lang="hi">
          {d.hindi.text}
        </p>
        <Button size="small" icon="copy" onClick={() => void copy(d.hindi.text, toast, "The Hindi description")}>
          Copy the Hindi
        </Button>
      </section>
    </div>
  );
}

function useDraft(pieceId: string) {
  const [d, setD] = useState<DraftView | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"save" | "again" | "first" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const write = async (attempt: number) => {
    setBusy(attempt ? "again" : "first");
    setError(null);
    try {
      const r = await post<DraftView>(`/jewellery/writing/pieces/${pieceId}/draft`, { attempt });
      setD(r);
      setText(r.website.text);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't write the drafts.");
    } finally {
      setBusy(null);
    }
  };
  const save = async () => {
    setBusy("save");
    setError(null);
    try {
      await post(`/jewellery/writing/pieces/${pieceId}/save`, { description: text });
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save it.");
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { d, text, setText, busy, error, write, save, reset: () => (setD(null), setText(""), setError(null)) };
}

/** The piece page's panel: drafts of the website description, an Instagram caption and the Hindi. */
export function WritePanel({ pieceId, name, hasDescription }: { pieceId: string; name: string; hasDescription: boolean }) {
  const toast = useToast();
  const refresh = useRefresh();
  const w = useDraft(pieceId);
  return (
    <Card title="Write the description" sub="Drafts from the piece's details: metal and purity, weights, stones, work, occasions, hallmark and certificate, never a price. Nothing is saved or published until you press Save to the piece." className="wr-panel">
      {!w.d ? (
        <Explained why={hasDescription ? `${name} has a description already. A new draft replaces it only if you save it.` : `${name} has no description yet, so the website shows only its details.`}>
          {(why) => (
            <Button variant="primary" icon="sparkles" busy={w.busy === "first"} onClick={() => void w.write(0)} aria-describedby={why}>
              Write the description
            </Button>
          )}
        </Explained>
      ) : (
        <Drafts
          d={w.d}
          text={w.text}
          setText={w.setText}
          busy={w.busy === "save" || w.busy === "again" ? w.busy : null}
          onAgain={() => void w.write(w.d!.attempt + 1)}
          onSave={async () => {
            if (await w.save()) {
              toast("Description saved to the piece");
              void refresh();
              w.reset();
            }
          }}
        />
      )}
      {w.error && (
        <p className="form-error" role="alert">
          {w.error}
        </p>
      )}
    </Card>
  );
}

interface SimilarItem {
  id: string;
  tag: string;
  name: string;
  category: string;
  purity: string;
  purity_label: string;
  net_label: string;
  photo: string;
  stone: string | null;
  status: string;
  price_label: string;
  reason: string;
}

/** "Similar pieces" on the piece page, each with why. */
export function SimilarPieces({ pieceId }: { pieceId: string }) {
  const q = useApi<{ items: SimilarItem[]; how: string }>(`/jewellery/writing/pieces/${pieceId}/similar`);
  return (
    <Card title="Similar pieces" sub={q.data?.how ?? "Pieces for sale like this one, with why each is similar."}>
      {q.isLoading ? (
        <Loading />
      ) : q.error || !q.data ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : q.data.items.length ? (
        <ul className="wr-similar" aria-label="Similar pieces">
          {q.data.items.map((s) => (
            <li key={s.id} className="wr-similar__item">
              <PieceImage photo={s.photo} category={s.category} purity={s.purity} stone={s.stone} name={s.name} />
              <div className="wr-similar__body">
                <Link to={`/catalogue/${s.id}`} className="wr-similar__name">
                  {s.name}
                </Link>
                <span className="muted small">
                  {s.purity_label} · {s.net_label}
                  {s.price_label ? ` · ${s.price_label}` : ""}
                </span>
                <span className="small">{s.reason}</span>
                {s.status === "reserved" && <Badge tone="warn">Reserved</Badge>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="store" title="Nothing similar for sale">
          <p>When pieces of the same kind, metal or weight are in stock, they show here.</p>
        </Empty>
      )}
    </Card>
  );
}

interface Missing {
  count: number;
  items: { id: string; tag: string; name: string; category: string; purity: string; photo: string; stone: string | null }[];
  can_write: boolean;
}

/** The catalogue's line: how many pieces for sale have no description, and the review list. */
export function MissingDescriptions() {
  const can = useCan();
  const q = useApi<Missing>("/jewellery/writing/missing");
  const [open, setOpen] = useState(false);
  if (!q.data || !q.data.count) return null;
  const edit = can("catalogue", "edit") && q.data.can_write;
  return (
    <section className="card jw-explain wr-missing" data-pad aria-label="Pieces without a description">
      <Explained why={edit ? "Drafts a description for each from its details, one at a time. You read each one and save it or skip it; nothing is saved without you." : "The owner or sales can write them from each piece's details."}>
        {(why) => (
          <div className="wr-missing__row">
            <p className="wr-missing__n">
              Pieces without a description: <strong className="num">{q.data!.count}</strong>
            </p>
            {edit && (
              <Button icon="sparkles" onClick={() => setOpen(true)} aria-describedby={why}>
                Write descriptions for these
              </Button>
            )}
          </div>
        )}
      </Explained>
      {edit && <ReviewDialog open={open} onClose={() => setOpen(false)} items={q.data.items} />}
    </section>
  );
}

/** One piece at a time: its draft, then "Save and go to the next" or "Skip this one". Never saves without a press. */
function ReviewDialog({ open, onClose, items }: { open: boolean; onClose: () => void; items: Missing["items"] }) {
  const refresh = useRefresh();
  const toast = useToast();
  // The list as it was when the review started, so saving one doesn't shuffle it.
  const [list, setList] = useState(items);
  const [i, setI] = useState(0);
  const [done, setDone] = useState({ saved: 0, skipped: 0 });
  useEffect(() => {
    if (open) {
      setList(items);
      setI(0);
      setDone({ saved: 0, skipped: 0 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const cur = list[i];
  const close = () => {
    if (done.saved) void refresh();
    onClose();
  };
  return (
    <Dialog open={open} onClose={close} title="Write descriptions" description="Each draft is made from that piece's details. Read it, change it if you like, then save it to the piece or skip it." size="large">
      <div className="dialog__body">
        <Progress value={Math.min(i, list.length)} max={list.length} label={`${Math.min(i, list.length)} of ${list.length} looked at`} />
        <p className="muted small">
          {plural(done.saved, "description")} saved, {done.skipped} skipped.
        </p>
        {cur ? (
          <ReviewOne
            key={cur.id}
            item={cur}
            position={`${i + 1} of ${list.length}`}
            onSaved={() => {
              setDone((x) => ({ ...x, saved: x.saved + 1 }));
              toast(`Saved to ${cur.name}`);
              setI(i + 1);
            }}
            onSkip={() => {
              setDone((x) => ({ ...x, skipped: x.skipped + 1 }));
              setI(i + 1);
            }}
          />
        ) : (
          <Empty icon="check" title="That's every piece on the list">
            <p>
              {plural(done.saved, "description")} saved and {plural(done.skipped, "piece")} skipped. Skipped pieces stay on the list for next time.
            </p>
          </Empty>
        )}
        <div className="dialog__actions">
          <Button onClick={close}>{cur ? "Stop for now" : "Close"}</Button>
        </div>
      </div>
    </Dialog>
  );
}

function ReviewOne({ item, position, onSaved, onSkip }: { item: Missing["items"][number]; position: string; onSaved: () => void; onSkip: () => void }) {
  const w = useDraft(item.id);
  useEffect(() => {
    void w.write(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);
  return (
    <div className="wr-review">
      <div className="wr-review__head">
        <PieceImage photo={item.photo} category={item.category} purity={item.purity} stone={item.stone} name={item.name} />
        <div>
          <p className="muted small">{position}</p>
          <h3 className="wr-review__name">
            <Link to={`/catalogue/${item.id}`} target="_blank">
              {item.name}
            </Link>
          </h3>
          <p className="muted small">{item.tag}</p>
        </div>
      </div>
      {!w.d ? (
        w.error ? (
          <p className="form-error" role="alert">
            {w.error}
          </p>
        ) : (
          <Loading label="Writing the drafts" />
        )
      ) : (
        <Drafts
          d={w.d}
          text={w.text}
          setText={w.setText}
          busy={w.busy === "save" || w.busy === "again" ? w.busy : null}
          saveLabel="Save and go to the next"
          onAgain={() => void w.write(w.d!.attempt + 1)}
          onSave={async () => {
            if (await w.save()) onSaved();
          }}
          extra={
            <Button variant="quiet" disabled={!!w.busy} onClick={onSkip}>
              Skip this one
            </Button>
          }
        />
      )}
      {w.d && w.error && (
        <p className="form-error" role="alert">
          {w.error}
        </p>
      )}
    </div>
  );
}

interface StockLine {
  kind: "slow" | "fast" | "low";
  text: string;
  link: string | null;
  category: string;
  count: number;
}

interface StockSays {
  slow: StockLine[];
  fast: StockLine[];
  low: StockLine[];
  empty: { slow: string; fast: string; low: string };
  notes: string[];
}

const GROUPS: { key: "slow" | "fast" | "low"; title: string }[] = [
  { key: "low", title: "Running low" },
  { key: "fast", title: "Sold fastest in the last 90 days" },
  { key: "slow", title: "In stock over 180 days" },
];

/** Reports' "What the stock says": plain sentences from the stock and the last 90 days' sales. */
export function StockSaysCard() {
  const q = useApi<StockSays>("/jewellery/writing/stock-suggestions");
  return (
    <Card title="What the stock says" sub="From the catalogue: what's running low against the last 90 days' sales, what sold fastest by kind and weight, and what has waited longest. Days in stock count from the day a piece was added. Every figure is from the records.">
      {q.isLoading ? (
        <Loading />
      ) : q.error || !q.data ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <div className="wr-says">
          {GROUPS.map((g) => {
            const lines = q.data![g.key];
            return (
              <section key={g.key} className="wr-says__group" aria-labelledby={`says-${g.key}`}>
                <h4 id={`says-${g.key}`} className="jw-label">
                  {g.title}
                </h4>
                {lines.length ? (
                  <ul className="wr-says__list">
                    {lines.map((l, i) => (
                      <li key={i}>
                        <span>{l.text}</span>
                        {l.link && (
                          <Link to={l.link} className="small nowrap">
                            Open in the catalogue
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted small">{q.data!.empty[g.key]}</p>
                )}
              </section>
            );
          })}
          {q.data.notes.map((n) => (
            <Note key={n} tone="warn">
              {n}
            </Note>
          ))}
        </div>
      )}
    </Card>
  );
}
