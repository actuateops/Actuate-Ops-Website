// One stock check. While it's counting: the counting screen, made for a
// phone or tablet in the shop. A USB or Bluetooth scanner types each tag
// into the big box and presses Enter; a tag or HUID can be typed too, and
// where the browser can read barcodes, the camera scans them. Each scan
// says at once, large and aloud to screen readers (with a short sound or
// buzz where allowed), whether the piece was counted, was already counted
// or wasn't expected and why. The progress, what's still to find by
// category, undo and finishing sit below. Once it's finished: the results.
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { num, plural } from "../../../../../shared/format.ts";
import { useCan } from "../../../../app/boot.tsx";
import { post } from "../../../../lib/api.ts";
import { useApi } from "../../../../lib/data.ts";
import { ConfirmDialog, Dialog } from "../../../../components/Dialog.tsx";
import { Field } from "../../../../components/fields.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Badge, Button, Empty, ErrorNote, Explained, Loading, More, Note, PageHead, Progress, Segmented, Stat, StatGrid } from "../../../../components/ui.tsx";
import { WHY_SHORT, type CheckDetail, type MissingRow, type ScanResult } from "./types.ts";
import "../../jewellery.css";
import "./stocktake.css";

export function CheckPage() {
  const { id = "" } = useParams();
  const q = useApi<CheckDetail>(`/jewellery/stocktake/checks/${id}`);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorNote error={q.error} retry={() => void q.refetch()} />;
  return q.data.check.status === "open" ? <Counting d={q.data} path={`/jewellery/stocktake/checks/${id}`} /> : <Results d={q.data} />;
}

const head = (d: CheckDetail) => [d.check.store?.name, d.check.scope_label].filter(Boolean).join(" · ");

// ---------- Feedback: sound, buzz and words ----------

type Tone = "good" | "info" | "warn" | "bad";
interface Feedback {
  key: number;
  tone: Tone;
  title: string;
  name: string;
  line: string;
  why: string;
}

const SOUND_KEY = "jw.stock.sound";
let audio: AudioContext | null = null;
/** A short beep: high for counted, two for already counted, low for a problem. Quiet if the browser won't play it. */
function beep(tone: Tone) {
  try {
    audio ??= new AudioContext();
    const notes: [number, number][] = tone === "good" ? [[1046, 0.09]] : tone === "info" ? [[784, 0.06], [784, 0.06]] : [[262, 0.28]];
    let t = audio.currentTime;
    for (const [f, len] of notes) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = f;
      o.type = tone === "good" || tone === "info" ? "sine" : "square";
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + len + 0.02);
      t += len + 0.06;
    }
  } catch {
    // No sound here: the words and colour still say it.
  }
}
function buzz(tone: Tone) {
  try {
    navigator.vibrate?.(tone === "good" ? 40 : tone === "info" ? [30, 50, 30] : [90, 60, 90]);
  } catch {
    // No vibration on this device.
  }
}

function feedbackOf(s: ScanResult, key: number): Feedback {
  const p = s.piece;
  const line = p ? [p.tag, p.purity_label, p.net_label ? `${p.net_label} net` : ""].filter(Boolean).join(" · ") : s.code;
  if (s.result === "found") return { key, tone: "good", title: "Counted", name: p?.name ?? s.code, line, why: "" };
  if (s.result === "already") return { key, tone: "info", title: s.expected ? "Already counted" : "Already noted as not expected", name: p?.name ?? s.code, line, why: s.expected ? "Scanning it again changes nothing." : s.message };
  return { key, tone: s.why === "not_found" || s.why === "sold" ? "bad" : "warn", title: `Not expected: ${WHY_SHORT[s.why ?? ""] ?? "see why"}`, name: p?.name ?? s.code, line, why: s.message };
}

/** Can this browser read barcodes with the camera? */
const cameraScan = () => typeof window !== "undefined" && "BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia;

// ---------- Counting ----------

function Counting({ d, path }: { d: CheckDetail; path: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const can = useCan();
  const id = useId();
  const c = d.check;
  const [code, setCode] = useState("");
  const [fb, setFb] = useState<Feedback | null>(null);
  const [live, setLive] = useState("");
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState(() => {
    try {
      return localStorage.getItem(SOUND_KEY) !== "off";
    } catch {
      return true;
    }
  });
  const [cat, setCat] = useState("");
  const [camera, setCamera] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const queue = useRef<string[]>([]);
  const running = useRef(false);
  const seq = useRef(0);
  const canCamera = useState(cameraScan)[0];
  const soundRef = useRef(sound);
  soundRef.current = sound;

  const show = useCallback((f: Feedback, words: string) => {
    setFb(f);
    setLive(words);
    if (soundRef.current) beep(f.tone);
    buzz(f.tone);
  }, []);

  const put = useCallback(
    (next: CheckDetail) => {
      qc.setQueryData(["api", path], next);
      void qc.invalidateQueries({ queryKey: ["api", "/jewellery/stocktake"], exact: true });
    },
    [qc, path],
  );

  // Scans go one at a time, in the order they came: a scanner can be faster than the network.
  const drain = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    while (queue.current.length) {
      const next = queue.current.shift()!;
      try {
        const r = await post<CheckDetail & { scan: ScanResult }>(`${path}/scan`, { code: next });
        const { scan, ...rest } = r;
        put(rest);
        const f = feedbackOf(scan, ++seq.current);
        show(f, `${f.title}. ${f.name}. ${f.why}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Couldn't count that.";
        show({ key: ++seq.current, tone: "bad", title: "Couldn't count that", name: next, line: "", why: msg }, `Couldn't count ${next}. ${msg}`);
      }
    }
    running.current = false;
    setBusy(false);
  }, [path, put, show]);

  const submit = (raw: string) => {
    const v = raw.trim();
    if (!v) return;
    queue.current.push(v);
    void drain();
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit(code);
    setCode("");
    input.current?.focus();
  };

  const undo = async () => {
    setUndoing(true);
    try {
      const r = await post<CheckDetail & { message: string }>(`${path}/undo`, {});
      put(r);
      setFb(null);
      setLive(r.message);
      toast(r.message);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't undo it.", "error");
    } finally {
      setUndoing(false);
      input.current?.focus();
    }
  };

  const n = c.counts;
  const pct = n.expected ? Math.round((n.seen / n.expected) * 100) : 0;
  const cats = d.by_category.filter((x) => x.missing > 0);
  const shown = d.missing.filter((m) => !cat || m.category === cat);
  useEffect(() => {
    if (cat && !cats.some((x) => x.category === cat)) setCat("");
  }, [cat, cats]);

  return (
    <>
      <PageHead
        back={{ to: "/stock-check", label: "Stock check" }}
        title={`Counting ${c.store ? c.store.name : c.number}`}
        sub={`${c.number} · ${c.scope_label} · started ${c.date_label}${c.started_by ? ` by ${c.started_by}` : ""}${c.include_out ? " · includes pieces with craftsmen and on approval" : ""}`}
        actions={
          d.can_finish && (
            <Button variant="primary" icon="check" onClick={() => setFinishing(true)}>
              Finish the check
            </Button>
          )
        }
      />
      <div className="st-count">
        {d.can_scan ? (
          <section className="card st-scan" data-pad aria-labelledby={`${id}-scan-title`}>
            <h2 className="card__title" id={`${id}-scan-title`}>
              Scan each tag
            </h2>
            <form className="st-scan__form" onSubmit={onSubmit} aria-label="Count a piece by its tag">
              <label className="sr-only" htmlFor={`${id}-code`}>
                Tag or HUID
              </label>
              <input
                ref={input}
                id={`${id}-code`}
                className="st-scan__input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Scan or type a tag"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                enterKeyHint="go"
                autoFocus
                aria-describedby={`${id}-how`}
              />
              <Button type="submit" variant="primary" icon="check" className="st-scan__go" busy={busy && !code}>
                Count it
              </Button>
            </form>
            <p className="muted small" id={`${id}-how`}>
              A scanner types the tag and presses Enter, so keep the cursor in this box. You can also type a tag (42 or TAG-0042) or a HUID.
            </p>
            <div className="st-feedback" data-tone={fb?.tone ?? "idle"} key={fb?.key ?? 0} aria-hidden="true">
              {fb ? (
                <>
                  <p className="st-feedback__title">{fb.title}</p>
                  <p className="st-feedback__name">{fb.name}</p>
                  {fb.line && <p className="st-feedback__line num">{fb.line}</p>}
                  {fb.why && <p className="st-feedback__why">{fb.why}</p>}
                </>
              ) : (
                <>
                  <p className="st-feedback__title">Ready</p>
                  <p className="st-feedback__why">Each scan shows here: counted, already counted, or not expected and why.</p>
                </>
              )}
            </div>
            <div className="st-scan__tools">
              {canCamera ? (
                <Explained why="Uses this device's camera instead of a scanner. Hold each tag still in the frame.">
                  {(db) => (
                    <Button icon="camera" onClick={() => setCamera(true)} aria-describedby={db}>
                      Scan with the camera
                    </Button>
                  )}
                </Explained>
              ) : (
                <p className="muted small">This browser can't read barcodes with the camera. Use a scanner, or type the tags.</p>
              )}
              <Explained why={sound ? "A short beep for each scan, and a low one when something's wrong." : "No beeps. The colour and words still show each result."}>
                {(db) => (
                  <Button
                    size="small"
                    aria-pressed={sound}
                    aria-describedby={db}
                    onClick={() => {
                      const next = !sound;
                      setSound(next);
                      try {
                        localStorage.setItem(SOUND_KEY, next ? "on" : "off");
                      } catch {
                        // Private browsing: the choice lasts for this page.
                      }
                    }}
                  >
                    {sound ? "Sound on" : "Sound off"}
                  </Button>
                )}
              </Explained>
            </div>
            <p className="sr-only" aria-live="assertive" aria-atomic="true">
              {live}
            </p>
          </section>
        ) : (
          <Note tone="info">Your role can follow this count but not scan. Sales or the owner scan the tags.</Note>
        )}

        <section className="card st-progress" data-pad aria-labelledby={`${id}-prog`}>
          <div className="st-progress__head">
            <h2 className="card__title" id={`${id}-prog`}>
              {pct}% counted
            </h2>
            <span className="muted small">
              {num(n.seen)} of {plural(n.expected, "piece")}
            </span>
          </div>
          <Progress value={n.seen} max={n.expected} label="Pieces counted" />
          <StatGrid count={4}>
            <Stat label="Expected" value={num(n.expected)} detail="On the list when it started" />
            <Stat label="Counted" value={num(n.seen)} tone="good" />
            <Stat label="Still to find" value={num(n.missing)} tone={n.missing ? "warn" : "good"} />
            <Stat label="Not expected" value={num(n.extra)} tone={n.extra ? "bad" : undefined} detail={n.extra ? "Put them aside" : "None so far"} />
          </StatGrid>
          {d.can_scan && (
            <Explained why={d.last_scan ? `Takes back ${d.last_scan.name ? `${d.last_scan.name} (${d.last_scan.tag})` : d.last_scan.tag}, if it was scanned by mistake.` : "Takes back the last scan, if it was a mistake. Nothing's scanned yet."}>
              {(db) => (
                <Button icon="refresh" busy={undoing} disabled={!d.last_scan} onClick={() => void undo()} aria-describedby={db}>
                  Undo the last scan
                </Button>
              )}
            </Explained>
          )}
        </section>

        <section className="card st-missing" data-pad aria-labelledby={`${id}-miss`}>
          <h2 className="card__title" id={`${id}-miss`}>
            Still to find {n.missing ? `(${num(n.missing)})` : ""}
          </h2>
          {n.missing ? (
            <>
              {cats.length > 1 && (
                <Segmented
                  label="Category"
                  value={cat}
                  onChange={setCat}
                  options={[{ value: "", label: "All", count: n.missing }, ...cats.map((x) => ({ value: x.category, label: x.label, count: x.missing }))]}
                />
              )}
              <MissingList rows={shown} links={can("catalogue")} />
            </>
          ) : (
            <Empty icon="check" title="Every piece is counted">
              <p>{d.can_finish ? "Finish the check to keep the result." : "Someone who counts can finish the check."}</p>
            </Empty>
          )}
        </section>

        {d.extra.length > 0 && <ExtraList d={d} />}

        {d.recent.length > 0 && (
          <section className="card st-section" data-pad aria-labelledby={`${id}-recent`}>
            <h2 className="card__title" id={`${id}-recent`}>
              Latest scans
            </h2>
            <ul className="st-rows">
              {d.recent.map((r) => (
                <li key={r.n}>
                  <span className="st-rows__main">
                    <strong>{r.name || r.tag}</strong>
                    <span className="muted small">
                      {r.tag}
                      {r.kind === "found" && r.detail ? ` · ${r.detail}` : ""} · {r.at_label}
                      {r.by ? ` · ${r.by}` : ""}
                    </span>
                  </span>
                  {r.kind === "found" ? <Badge tone="good">Counted</Badge> : <Badge tone="warn">Not expected</Badge>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {d.can_cancel && (
          <More>
            <Explained why="Use this if the check was started by mistake or for the wrong store. Nothing in the catalogue changes, and the store can start a new check.">
              {(db) => (
                <Button variant="quiet" onClick={() => setCancelling(true)} aria-describedby={db}>
                  Cancel this check
                </Button>
              )}
            </Explained>
          </More>
        )}
      </div>

      {camera && <CameraDialog onClose={() => (setCamera(false), input.current?.focus())} onCode={submit} feedback={fb} />}
      <FinishDialog open={finishing} onClose={() => setFinishing(false)} d={d} path={path} onDone={put} />
      <CancelDialog open={cancelling} onClose={() => setCancelling(false)} d={d} path={path} onDone={put} />
    </>
  );
}

function MissingList({ rows, links, touched }: { rows: MissingRow[]; links: boolean; touched?: boolean }) {
  return (
    <ul className="st-rows" aria-label="Pieces not found">
      {rows.map((m) => (
        <li key={m.piece_id}>
          <span className="st-rows__main">
            {links ? <Link to={`/catalogue/${m.piece_id}`}>{m.name}</Link> : <strong>{m.name}</strong>}
            <span className="muted small">
              {m.tag} · {m.category_label} · {m.purity_label} · <span className="num">{m.net_label}</span>
            </span>
            {touched && m.touched && <span className="muted small">{m.touched}</span>}
          </span>
          {m.place && <span className="st-rows__place">{touched ? `Last recorded: ${m.place}` : m.place}</span>}
        </li>
      ))}
    </ul>
  );
}

function ExtraList({ d }: { d: CheckDetail }) {
  const can = useCan();
  return (
    <section className="card st-section" data-pad aria-labelledby="st-extra">
      <h2 className="card__title" id="st-extra">
        Not expected ({num(d.extra.length)})
      </h2>
      <p className="card__sub">Scanned, but not on this check's list. Put them aside for the owner.</p>
      <ul className="st-rows">
        {d.extra.map((x) => (
          <li key={x.n}>
            <span className="st-rows__main">
              {x.piece_id && can("catalogue") ? <Link to={`/catalogue/${x.piece_id}`}>{x.name}</Link> : <strong>{x.name || x.code}</strong>}
              <span className="muted small">{x.why_text}</span>
            </span>
            <Badge tone={x.why === "not_found" || x.why === "sold" ? "bad" : "warn"}>{WHY_SHORT[x.why] ?? "Not expected"}</Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- The camera ----------

interface Detector {
  detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}
interface DetectorClass {
  new (o?: { formats: string[] }): Detector;
  getSupportedFormats?: () => Promise<string[]>;
}

function CameraDialog({ onClose, onCode, feedback }: { onClose: () => void; onCode: (code: string) => void; feedback: Feedback | null }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"starting" | "on" | "error">("starting");
  const [error, setError] = useState("");
  const send = useRef(onCode);
  send.current = onCode;
  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;
    void (async () => {
      try {
        const D = (window as unknown as { BarcodeDetector: DetectorClass }).BarcodeDetector;
        const have = (await D.getSupportedFormats?.()) ?? ["code_128"];
        const formats = ["code_128", "qr_code"].filter((f) => have.includes(f));
        if (!formats.includes("code_128")) throw new Error("This browser's camera scanning can't read the studio's tags. Use a scanner, or type the tags.");
        const det = new D({ formats });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped) return;
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        setState("on");
        let last = "";
        let lastAt = 0;
        const tick = async () => {
          if (stopped) return;
          try {
            const found = await det.detect(v);
            const value = found[0]?.rawValue?.trim();
            // The same tag held in the frame counts once; a different one straight away.
            if (value && (value !== last || Date.now() - lastAt > 3000)) {
              last = value;
              lastAt = Date.now();
              send.current(value);
            }
          } catch {
            // A frame that couldn't be read: try the next.
          }
          timer = window.setTimeout(() => void tick(), 250);
        };
        void tick();
      } catch (err) {
        setState("error");
        setError(err instanceof Error && err.name === "NotAllowedError" ? "The camera wasn't allowed. Allow it in the browser's site settings, or use a scanner." : err instanceof Error ? err.message : "The camera couldn't start.");
      }
    })();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <Dialog open onClose={onClose} title="Scan with the camera" description="Hold each tag's barcode flat and still in the frame. Each one is counted as it's read." size="large">
      <div className="dialog__body">
        {state === "error" ? (
          <Note tone="warn">{error}</Note>
        ) : (
          <div className="st-camera">
            <video ref={video} muted playsInline aria-label="Camera view" />
            {state === "starting" && <p className="st-camera__note">Starting the camera…</p>}
          </div>
        )}
        <div className="st-feedback" data-tone={feedback?.tone ?? "idle"} data-compact key={feedback?.key ?? 0} aria-hidden="true">
          <p className="st-feedback__title">{feedback ? feedback.title : "Waiting for a tag"}</p>
          {feedback && <p className="st-feedback__name">{feedback.name}</p>}
          {feedback?.why && <p className="st-feedback__why">{feedback.why}</p>}
        </div>
        <div className="dialog__actions">
          <Button variant="primary" onClick={onClose}>
            Done with the camera
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

// ---------- Finishing and cancelling ----------

function FinishDialog({ open, onClose, d, path, onDone }: { open: boolean; onClose: () => void; d: CheckDetail; path: string; onDone: (next: CheckDetail) => void }) {
  const id = useId();
  const toast = useToast();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = d.check.counts;
  return (
    <Dialog open={open} onClose={onClose} title="Finish the check?" description={n.missing ? `${plural(n.missing, "piece")} ${n.missing === 1 ? "hasn't" : "haven't"} been found. Finishing keeps them on the result as missing, with where each was last recorded, and puts them in Needs a person.` : "Every piece on the list is counted."}>
      {open && (
        <div className="dialog__body">
          {n.missing > 0 && (
            <div className="st-finishlist">
              <MissingList rows={d.missing} links={false} />
            </div>
          )}
          {n.extra > 0 && <p className="muted small">{plural(n.extra, "scan")} {n.extra === 1 ? "wasn't" : "weren't"} expected. They stay on the result too.</p>}
          <Field label="Note (optional)" id={`${id}-note`} hint="Anything to remember about this count: where you looked, who helped.">
            <textarea id={`${id}-note`} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} aria-describedby={`${id}-note-hint`} />
          </Field>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            <Button onClick={onClose}>Keep counting</Button>
            <Button
              variant="primary"
              icon="check"
              busy={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  const r = await post<CheckDetail & { message: string }>(`${path}/finish`, { note });
                  onDone(r);
                  toast(r.message);
                  onClose();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Couldn't finish it.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Finish the check
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function CancelDialog({ open, onClose, d, path, onDone }: { open: boolean; onClose: () => void; d: CheckDetail; path: string; onDone: (next: CheckDetail) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={`Cancel ${d.check.number}?`}
      body={<p>The scans so far are kept on the cancelled check, but it has no result. Nothing in the catalogue changes.</p>}
      confirmLabel="Cancel this check"
      cancelLabel="Keep counting"
      danger
      busy={busy}
      onConfirm={async () => {
        setBusy(true);
        try {
          const r = await post<CheckDetail & { message: string }>(`${path}/cancel`, {});
          onDone(r);
          toast(r.message);
          onClose();
        } catch (err) {
          toast(err instanceof Error ? err.message : "Couldn't cancel it.", "error");
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

// ---------- Results ----------

function Results({ d }: { d: CheckDetail }) {
  const can = useCan();
  const c = d.check;
  const n = c.counts;
  const cancelled = c.status === "cancelled";
  return (
    <>
      <PageHead back={{ to: "/stock-check", label: "Stock check" }} title={`Stock check ${c.number}`} sub={`${head(d)} · counted ${c.date_label}${c.closed_label ? ` · ${cancelled ? "cancelled" : "finished"} ${c.closed_label}` : ""}${d.finished_by ? ` by ${d.finished_by}` : ""}`} />
      <div className="jw-stack">
        {cancelled ? (
          <Note tone="neutral">This check was cancelled, so it has no result. Nothing in the catalogue changed.</Note>
        ) : n.missing ? (
          <Note tone="warn">
            {plural(n.missing, "piece")} of {num(n.expected)} {n.missing === 1 ? "wasn't" : "weren't"} found. Each is listed below with where it was last recorded.
          </Note>
        ) : (
          <Note tone="good" icon="check">
            All {plural(n.expected, "piece")} were found.
          </Note>
        )}
        {!cancelled && (
          <StatGrid count={4}>
            <Stat label="Expected" value={num(n.expected)} />
            <Stat label="Found" value={num(n.seen)} tone="good" />
            <Stat label="Missing" value={num(n.missing)} tone={n.missing ? "warn" : "good"} />
            <Stat label="Not expected" value={num(n.extra)} tone={n.extra ? "bad" : undefined} />
          </StatGrid>
        )}
        {d.note && (
          <section className="card st-section" data-pad aria-labelledby="st-note">
            <h2 className="card__title" id="st-note">
              Note
            </h2>
            <p className="st-note">{d.note}</p>
          </section>
        )}
        {!cancelled && n.missing > 0 && (
          <section className="card st-section" data-pad aria-labelledby="st-missing">
            <h2 className="card__title" id="st-missing">
              Missing ({num(n.missing)})
            </h2>
            <p className="card__sub">Where each was last recorded, and who last changed it.</p>
            <MissingList rows={d.missing} links={can("catalogue")} touched />
          </section>
        )}
        {d.extra.length > 0 && <ExtraList d={d} />}
        {!cancelled && d.by_category.length > 1 && (
          <section className="card st-section" data-pad aria-labelledby="st-cats">
            <h2 className="card__title" id="st-cats">
              By category
            </h2>
            <ul className="st-cats">
              {d.by_category.map((x) => (
                <li key={x.category}>
                  <span>{x.label}</span>
                  <span className="num">
                    {num(x.seen)} of {num(x.expected)}
                  </span>
                  {x.missing ? <Badge tone="warn">{num(x.missing)} missing</Badge> : <Badge tone="good">All found</Badge>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
