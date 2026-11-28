// Check-in at the door, made for a phone: a big count, which function it's
// for, a camera that reads guests' passes (where the browser can), and the
// list to find anyone by name. Two people at two doors stay in step: the
// list refreshes every few seconds.

import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { keepPreviousData } from "@tanstack/react-query";
import type { Rec } from "../../../shared/schema.ts";
import { addDays, formatTime, relativeDay } from "../../../shared/dates.ts";
import { num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post, qs } from "../../lib/api.ts";
import { useAction, useApi, useList } from "../../lib/data.ts";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, Empty, ErrorNote, Loading, Note, PageHead, Progress, Segmented } from "../../components/ui.tsx";
import { dateRange, isOn, LinkBtn, sideLabel, timeRange, useLocalNow, useLocalValues, type Ev, type Fn, type Guest } from "./common.tsx";
import "./events.css";

interface Door {
  event: { id: string; name: string; functions: Fn[] | null; start: string };
  function_id: string;
  guests: { id: string; name: string; phone: string; side: string; pax: number; status: string; room: string; at: string | null }[];
  counts: { expected: number; checkedIn: number; guests: number };
}

interface Result {
  n: number;
  tone: "good" | "warn" | "bad";
  title: string;
  detail: string;
}

type Show = "waiting" | "in" | "all";
const LIST_MAX = 80;
const RSVP_WORDS: Record<string, string> = { invited: "Hasn't replied", maybe: "Said maybe", no: "Said not coming" };

/** "today", "tomorrow" or "Sat 13 Dec", for the event picker. */
function whenLabel(e: Rec<Ev>, today: string): string {
  if (isOn(e.data.start, e.data.end, today)) return "today";
  const rel = relativeDay(e.data.start, today);
  return /^(Today|Tomorrow|Yesterday)$/.test(rel) ? rel.toLowerCase() : rel;
}

function useDoorEvents() {
  const { today } = useBoot();
  return useList<Ev>("event", { from: addDays(today, -1), not: "cancelled,completed", sort: "day", limit: 20 });
}

/** Today's event if there is one, else the next. */
function defaultEvent(items: Rec<Ev>[], today: string): Rec<Ev> | null {
  return items.find((e) => isOn(e.data.start, e.data.end, today)) ?? items.find((e) => e.data.start >= today) ?? items[0] ?? null;
}

export function Checkin() {
  const { id } = useParams();
  return id ? <Desk key={id} id={id} /> : <PickEvent />;
}

function PickEvent() {
  const boot = useBoot();
  const nav = useNavigate();
  const list = useDoorEvents();
  const pick = list.data ? defaultEvent(list.data.items, boot.today) : null;
  useEffect(() => {
    if (pick) nav(`/checkin/${pick.id}`, { replace: true });
  }, [pick?.id]); // eslint-disable-line
  const head = <PageHead title="Check-in" sub="Scan guests' passes or find them by name at the door." />;
  if (list.isLoading || pick)
    return (
      <>
        {head}
        <Loading label="Finding today's event" />
      </>
    );
  if (list.error)
    return (
      <>
        {head}
        <ErrorNote error={list.error} retry={() => void list.refetch()} />
      </>
    );
  return (
    <>
      {head}
      <Empty icon="qr" title="No events to check in" action={<LinkBtn to="/events">Open Events</LinkBtn>}>
        <p>Check-in opens for events from yesterday onwards that aren't done or cancelled. Add guests to an event and they show here on the day.</p>
      </Empty>
    </>
  );
}

function Desk({ id }: { id: string }) {
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const now = useLocalNow();
  const [params, setParams] = useSearchParams();
  const fn = params.get("fn") || "event";
  const events = useDoorEvents();
  // Switching function keeps the page (and the camera) up while its list loads.
  const q = useApi<Door>(`/events/events/${id}/checkin${qs({ function_id: fn })}`, { refetchInterval: 15_000, placeholderData: keepPreviousData });
  const stale = q.isPlaceholderData;
  const canEdit = can("guests", "edit");
  const canScan = typeof window !== "undefined" && "BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia;
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [search, setSearch] = useState("");
  const [show, setShow] = useState<Show>("waiting");
  const busy = useRef(false);
  const last = useRef<{ text: string; at: number } | null>(null);
  const seq = useRef(0);
  // Check-ins are per function, so changes made here are kept per function too.
  const key = (guestId: string) => `${fn}|${guestId}`;
  const server = useMemo(() => Object.fromEntries((q.data?.guests ?? []).map((g) => [`${q.data!.function_id}|${g.id}`, g.at])), [q.data]);
  const local = useLocalValues<string | null>(server);
  const checkin = useAction((b: { token?: string; guest_id?: string; undo?: boolean }) => post<{ guest: Rec<Guest>; already: boolean; at?: string; undone?: boolean }>(`/events/events/${id}/checkin`, { ...b, function_id: fn }));

  // A result stays up long enough to read, then clears for the next guest.
  useEffect(() => {
    if (!result) return;
    const t = window.setTimeout(() => setResult(null), result.tone === "good" ? 5000 : 8000);
    return () => window.clearTimeout(t);
  }, [result]);

  const say = (r: Omit<Result, "n">, buzz: number | number[]) => {
    seq.current += 1;
    setResult({ ...r, n: seq.current });
    navigator.vibrate?.(buzz);
  };

  const onScan = async (text: string) => {
    const t = Date.now();
    if (busy.current) return;
    if (last.current && last.current.text === text && t - last.current.at < 5000) return;
    last.current = { text, at: t };
    busy.current = true;
    try {
      const r = await checkin.mutateAsync({ token: text });
      const g = r.guest.data;
      const who = `${g.name}, ${plural(g.pax || 1, "person", "people")}`;
      if (r.already) say({ tone: "warn", title: `Already checked in at ${r.at ? formatTime(r.at) : "an earlier time"}`, detail: who }, [80, 60, 80]);
      else {
        local.set(key(r.guest.id), r.at ?? now.at);
        say({ tone: "good", title: `Checked in: ${who}`, detail: [sideLabel(g.side), g.room ? `Room ${g.room}` : ""].filter(Boolean).join(" · ") || "Welcome them in." }, 60);
      }
    } catch (err) {
      say({ tone: "bad", title: err instanceof Error ? err.message : "Couldn't read this pass.", detail: "Find the guest by name in the list below instead." }, [120, 60, 120]);
    } finally {
      busy.current = false;
    }
  };

  const byHand = async (g: Door["guests"][number], undo: boolean) => {
    const k = key(g.id);
    local.set(k, undo ? null : now.at);
    try {
      const r = await checkin.mutateAsync({ guest_id: g.id, undo });
      local.set(k, undo ? null : (r.at ?? now.at));
      if (undo) toast(`${g.name} is no longer checked in`);
      else if (r.already) toast(`${g.name} was already checked in at ${r.at ? formatTime(r.at) : "an earlier time"}`);
      else toast(`Checked in: ${g.name}, ${plural(g.pax, "person", "people")}`);
    } catch (err) {
      local.drop(k);
      toast(err instanceof Error ? err.message : "Couldn't save that. Try again.", "error");
    }
  };

  const head = (title: string, sub?: string) => (
    <PageHead
      title={title}
      sub={sub}
      actions={
        events.data && events.data.items.length > 0 ? (
          <label className="ev-evpick">
            <span className="sr-only">Event to check in</span>
            <select value={id} onChange={(e) => nav(`/checkin/${e.target.value}`)}>
              {!events.data.items.some((e) => e.id === id) && <option value={id}>{q.data?.event.name ?? "This event"}</option>}
              {events.data.items.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.data.name}, {whenLabel(e, boot.today)}
                </option>
              ))}
            </select>
          </label>
        ) : undefined
      }
    />
  );

  if (q.isLoading)
    return (
      <>
        {head("Check-in")}
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        {head("Check-in")}
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );

  const d = q.data;
  const fns = d.event.functions ?? [];
  const chosen = fns.find((f) => f.id === fn);
  const at = (g: Door["guests"][number]) => local.get(key(g.id)) ?? null;
  const inNow = d.guests.filter((g) => at(g));
  const checkedIn = inNow.reduce((s, g) => s + (g.pax || 1), 0);
  const expected = d.guests.filter((g) => g.status === "yes" || at(g)).reduce((s, g) => s + (g.pax || 1), 0);
  const toCome = Math.max(0, expected - checkedIn);
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const digits = search.replace(/\D/g, "");
  const match = (g: Door["guests"][number]) => !words.length || words.every((w) => `${g.name} ${g.room}`.toLowerCase().includes(w)) || (digits.length >= 4 && g.phone.replace(/\D/g, "").includes(digits));
  const pool = d.guests.filter((g) => (show === "all" ? true : show === "in" ? !!at(g) : !at(g)));
  const found = pool.filter(match);
  const list = found.slice(0, words.length ? 200 : LIST_MAX);

  return (
    <>
      {head("Check-in", `${d.event.name} · ${chosen ? [chosen.name, timeRange(chosen.start, chosen.end)].filter(Boolean).join(" ") : dateRange(d.event.start, null, boot.today, true)}`)}
      <div className="ev-door" data-stale={stale || undefined} aria-busy={stale || undefined}>
        <section className="card ev-counter" data-pad aria-label="Checked in so far">
          <p className="ev-counter__n" aria-live="polite">
            <span className="num">{num(checkedIn)}</span>
            <span className="ev-counter__of">of {num(expected)}</span>
          </p>
          <p className="ev-counter__label">{expected ? `people coming have checked in${chosen ? ` for the ${chosen.name.toLowerCase()}` : ""}` : "people checked in"}</p>
          {expected > 0 && <Progress value={checkedIn} max={expected} label="People checked in" />}
          <p className="muted small">{[expected ? `${plural(toCome, "person", "people")} still to come` : "", `${plural(d.counts.guests, "invitation")} on the list`].filter(Boolean).join(" · ")}</p>
        </section>

        {fns.length > 0 && (
          <section className="ev-fnpick" aria-label="Which function">
            <Segmented label="Checking in for" value={fn} options={[{ value: "event", label: "Whole event" }, ...fns.map((f) => ({ value: f.id, label: f.name }))]} onChange={(v) => setParams(v === "event" ? {} : { fn: v }, { replace: true })} />
            <p className="explained__why">Each function keeps its own check-in, so a guest can be checked in at the {fns[0]?.name.toLowerCase() ?? "first function"} and again later.</p>
          </section>
        )}

        {canEdit &&
          (canScan ? (
            <section className="card ev-scanbox" data-pad aria-label="Scan a pass">
              {scanning ? (
                <>
                  <Scanner
                    onCode={(t) => void onScan(t)}
                    onError={(m) => {
                      setScanning(false);
                      say({ tone: "bad", title: m, detail: "Find the guest by name in the list below instead." }, [120, 60, 120]);
                    }}
                  />
                  <Button size="small" icon="close" onClick={() => setScanning(false)}>
                    Stop scanning
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="primary" icon="camera" className="ev-bigbtn" onClick={() => setScanning(true)}>
                    Scan a pass
                  </Button>
                  <p className="explained__why">Opens the camera. Hold the QR code on the guest's pass in the frame; each pass checks in once per function.</p>
                </>
              )}
            </section>
          ) : (
            <Note tone="neutral" icon="qr">
              This browser can't scan codes. Search for the guest's name below and check them in from the list. (Chrome on Android can scan passes.)
            </Note>
          ))}

        {result && (
          <div key={result.n} className="ev-result" data-tone={result.tone} role={result.tone === "bad" ? "alert" : "status"}>
            <Icon name={result.tone === "good" ? "check" : result.tone === "warn" ? "clock" : "alert"} className="icon ev-result__icon" />
            <div>
              <p className="ev-result__title">{result.title}</p>
              {result.detail && <p className="ev-result__detail">{result.detail}</p>}
            </div>
          </div>
        )}

        <section className="card ev-doorlist" aria-label="Find a guest">
          <div className="ev-doorlist__bar">
            <label className="search-box search-box--big">
              <Icon name="search" />
              <span className="sr-only">Find a guest by name, room or mobile</span>
              <input type="search" value={search} placeholder="Name, room or mobile" autoComplete="off" onChange={(e) => setSearch(e.target.value)} />
            </label>
            <Segmented<Show>
              label="Show"
              value={show}
              onChange={setShow}
              options={[
                { value: "waiting", label: "To come", count: d.guests.length - inNow.length },
                { value: "in", label: "Checked in", count: inNow.length },
                { value: "all", label: "Everyone", count: d.guests.length },
              ]}
            />
          </div>
          {list.length ? (
            <ul className="ev-glist">
              {list.map((g) => {
                const when = at(g);
                const rsvp = RSVP_WORDS[g.status] ?? "";
                return (
                  <li key={g.id} className="ev-guest" data-in={when ? true : undefined}>
                    <div className="ev-guest__main">
                      <p className="ev-guest__name">{g.name}</p>
                      <p className="ev-guest__sub">{[plural(g.pax || 1, "person", "people"), sideLabel(g.side), g.room ? `Room ${g.room}` : "", rsvp].filter(Boolean).join(" · ")}</p>
                    </div>
                    {when ? (
                      <div className="ev-guest__end">
                        <span className="ev-guest__in">
                          <Icon name="check" />
                          In at {formatTime(when)}
                        </span>
                        {canEdit && (
                          <Button variant="quiet" aria-label={`Undo check-in for ${g.name}`} onClick={() => void byHand(g, true)}>
                            Undo
                          </Button>
                        )}
                      </div>
                    ) : canEdit ? (
                      <Button variant="primary" className="ev-bigbtn ev-bigbtn--row" aria-label={`Check in ${g.name}`} onClick={() => void byHand(g, false)}>
                        Check in
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty icon={words.length ? "search" : "users"} title={words.length ? "Nobody matches" : show === "in" ? "Nobody checked in yet" : show === "waiting" ? "Everyone's here" : "No guests on the list"}>
              <p>{words.length ? (show === "all" ? "Check the spelling, or try their mobile number." : "Try Everyone, or check the spelling.") : show === "waiting" && d.guests.length ? "Every guest on the list has checked in." : "Guests added to the event show here."}</p>
            </Empty>
          )}
          {found.length > list.length && (
            <p className="muted small ev-pad">
              Showing {num(list.length)} of {num(found.length)}. Search to find someone.
            </p>
          )}
        </section>
        <p className="muted small ev-door__foot">The list updates every 15 seconds, so check-ins at other doors show here too.</p>
      </div>
    </>
  );
}

interface DetectedCode {
  rawValue: string;
}
interface Detector {
  detect(source: HTMLVideoElement): Promise<DetectedCode[]>;
}
type DetectorClass = new (o: { formats: string[] }) => Detector;

/** The back camera, read a few times a second for a QR code. */
function Scanner({ onCode, onError }: { onCode: (text: string) => void; onError: (message: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const cb = useRef({ onCode, onError });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    cb.current = { onCode, onError };
  });
  useEffect(() => {
    const Ctor = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
    if (!Ctor) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;
    const detector = new Ctor({ formats: ["qr_code"] });
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current;
        if (!v) return;
        v.srcObject = stream;
        await v.play();
        setReady(true);
        const tick = async () => {
          if (stopped) return;
          try {
            if (v.readyState >= 2) {
              const found = await detector.detect(v);
              const text = found[0]?.rawValue;
              if (text) cb.current.onCode(text);
            }
          } catch {
            // A frame that couldn't be read; try the next one.
          }
          timer = window.setTimeout(() => void tick(), 220);
        };
        void tick();
      } catch (err) {
        const name = err instanceof DOMException ? err.name : "";
        cb.current.onError(name === "NotAllowedError" ? "The camera is blocked for this site. Allow it in the browser's settings to scan passes." : name === "NotFoundError" ? "This device has no camera to scan with." : "Couldn't open the camera.");
      }
    })();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <div className="ev-scan" data-ready={ready || undefined}>
      <video ref={video} playsInline muted aria-label="Camera view for scanning passes" />
      <span className="ev-scan__frame" aria-hidden="true" />
      {!ready && <p className="ev-scan__wait">Opening the camera…</p>}
    </div>
  );
}
