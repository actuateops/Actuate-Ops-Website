// One document, for review: the file on the left; on the right, every
// check with what it found, then the facts read from the file. Correct a
// fact and save, and the checks run again. Then accept it into the
// registers or reject it, and move on to the next one to check.

import { useEffect, useId, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { DOC_KINDS } from "../../../shared/entities.ts";
import { BILL_KINDS, failed } from "../../../shared/checks.ts";
import { formatMonth } from "../../../shared/dates.ts";
import { checkGstin, stateName } from "../../../shared/gst.ts";
import { money, num } from "../../../shared/format.ts";
import { patch, post } from "../../lib/api.ts";
import { useApi, useList, useRefresh } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { ConfirmDialog } from "../../components/Dialog.tsx";
import { Field, MoneyInput, Select } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, Card, Empty, ErrorNote, Loading, More, PageHead, Status } from "../../components/ui.tsx";
import { MonthSelect, cameBy, errorText, shortDate, statusesOf, useRun, type Doc } from "./common.tsx";

const FIELDS = ["kind", "period", "party", "gstin", "number", "date", "place", "taxable", "cgst", "sgst", "igst", "cess", "total", "note"] as const;
type FactKey = (typeof FIELDS)[number];
type Draft = Partial<Record<FactKey, string | number | null>>;

const same = (a: unknown, b: unknown) => (a ?? "") === (b ?? "");

function readByText(x: Doc, status: string | null, aiLive: boolean): string {
  const by = x.read_by || "";
  switch (by) {
    case "":
      return status === "new" ? "Being read now" : "Not read yet";
    case "rules":
      return "Read by the rules";
    case "staff":
      return "Entered by staff";
    case "register":
      return "Rows read from the register";
    case "nobody":
      return aiLive ? "This file couldn't be read, so a person fills in the details" : "Not read: AI is off on this install, so a person fills in the details";
    default:
      return `Read by ${by}${typeof x.confidence === "number" ? `, ${Math.round(x.confidence * 100)}% confident` : ""}`;
  }
}

export function DocumentPage() {
  const { id = "" } = useParams();
  const [sp] = useSearchParams();
  const client = sp.get("client") ?? "";
  const boot = useBoot();
  const can = useCan();
  const edit = can("documents", "edit");
  const nav = useNavigate();
  const toast = useToast();
  const refresh = useRefresh();
  // Fetched again every few seconds while the file is still being read.
  const q = useApi<Rec<Doc>>(id ? `/r/doc/${id}` : null, { refetchInterval: (query) => (query.state.data?.status === "new" ? 3000 : false) });
  const queue = useList<Doc>("doc", { status: "needs_review", parent: client || undefined, sort: "title", limit: 500 });
  // Unsaved changes belong to one document, so moving to the next never carries them over.
  const [edits, setEdits] = useState<{ id: string; v: Draft } | null>(null);
  const draft = edits && edits.id === id ? edits.v : null;
  const setDraft = (v: Draft | null) => setEdits(v ? { id, v } : null);
  const [confirm, setConfirm] = useState<"" | "read" | "leave">("");
  const { run, busy, working } = useRun();
  const readHint = useId();

  const back = { to: client ? `/documents?client=${client}` : "/documents", label: "Documents" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Document" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Document" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );

  const doc = q.data;
  const x = doc.data;
  const status = doc.status ?? "new";
  const value = <K extends FactKey>(k: K) => (draft && k in draft ? draft[k] : (x[k] as Draft[K]));
  const set = (k: FactKey, v: string | number | null) => setEdits((e) => ({ id, v: { ...(e && e.id === id ? e.v : {}), [k]: v } }));
  const changes: Draft = Object.fromEntries(FIELDS.filter((k) => draft && k in draft && !same(draft[k], x[k])).map((k) => [k, draft![k]]));
  const dirty = Object.keys(changes).length > 0;

  const others = (queue.data?.items ?? []).filter((d) => d.id !== doc.id);
  const title = doc.title.toLowerCase();
  const nextDoc = others.find((d) => d.title.toLowerCase() > title) ?? others[0] ?? null;
  const goNext = () => nextDoc && nav(`/documents/${nextDoc.id}${client ? `?client=${client}` : ""}`);

  const save = async (): Promise<boolean> => {
    if (!dirty) {
      setDraft(null);
      return true;
    }
    const r = await run(
      "save",
      () => patch<Rec<Doc>>(`/r/doc/${doc.id}`, changes),
      (saved) => {
        const n = failed(saved.data.checks).length;
        return n ? `Saved. ${n === 1 ? "1 check still fails" : `${num(n)} checks still fail`}.` : "Saved. Every check passes.";
      },
    );
    if (!r) return false;
    setDraft(null);
    return true;
  };
  const decide = async (to: "accepted" | "rejected") => {
    if (dirty && !(await save())) return;
    const before = status;
    const r = await run(to, () => post<{ updated: number }>("/ca/docs/decide", { ids: [doc.id], status: to }));
    if (!r) return;
    if (to === "accepted") toast("Accepted. It goes into the registers and the Tally export.", "info", nextDoc ? { label: "Next to check", run: goNext } : undefined);
    else
      toast("Rejected. It's left out of the registers.", "info", {
        label: "Undo",
        run: () =>
          void post("/ca/docs/decide", { ids: [doc.id], status: before === "accepted" ? "accepted" : "needs_review" })
            .then(() => refresh())
            .catch((err: unknown) => toast(errorText(err), "error")),
      });
  };
  const readAgain = async () => {
    setConfirm("");
    const r = await run("read", () => post<Rec<Doc>>(`/ca/docs/${doc.id}/read`), (d) => (d.data.read_by === "nobody" ? "It couldn't be read this time. Fill in the details from the file." : "Read again and checked."));
    if (r) setDraft(null);
  };

  const checks = [...(x.checks ?? [])].sort((a, b) => Number(a.ok) - Number(b.ok));
  const bad = checks.filter((c) => !c.ok).length;
  const kind = String(value("kind") ?? "");
  const isBill = BILL_KINDS.includes(kind);
  // Bank statements and the like have no supplier, number or tax to read.
  const showBill = kind !== "bank_statement" && kind !== "other";
  const num0 = (k: FactKey) => (typeof value(k) === "number" ? (value(k) as number) : 0);
  const sum = num0("taxable") + num0("cgst") + num0("sgst") + num0("igst") + num0("cess");
  const total = value("total");
  const gstin = String(value("gstin") ?? "");
  const g = gstin ? checkGstin(gstin) : null;
  const lock = working;

  return (
    <>
      <PageHead
        back={back}
        title={
          <>
            {x.filename || "Document entered by hand"} <Status options={statusesOf("doc")} value={status} />
          </>
        }
        sub={
          <>
            <Link to={`/clients/${x.client_id}`}>{x.client_name}</Link>
            {x.period ? `, ${formatMonth(x.period)}` : ""}.{cameBy(x.source) ? ` ${cameBy(x.source)}.` : ""}
          </>
        }
        actions={
          edit && (
            <>
              <Button variant="primary" icon="check" busy={busy("accepted")} disabled={(lock && !busy("accepted")) || status === "accepted"} onClick={() => void decide("accepted")}>
                Accept
              </Button>
              <Button icon="close" busy={busy("rejected")} disabled={(lock && !busy("rejected")) || status === "rejected"} onClick={() => void decide("rejected")}>
                Reject
              </Button>
              <Button icon="refresh" busy={busy("read")} disabled={(lock && !busy("read")) || !x.file_id} aria-describedby={readHint} onClick={() => (dirty ? setConfirm("read") : void readAgain())}>
                Read again
              </Button>
              <Button icon="arrowRight" disabled={!nextDoc || lock} title={nextDoc ? undefined : "Nothing else is waiting to be checked"} onClick={() => (dirty ? setConfirm("leave") : goNext())}>
                Next to check
              </Button>
            </>
          )
        }
      />

      <div className="ca-review">
        <Viewer doc={doc} />
        <div className="ca-stack">
          <Card title="Checks" sub={status === "new" && !checks.length ? "Reading the file. The checks appear in a moment." : !checks.length ? "Not checked yet." : bad ? `${num(bad)} of ${num(checks.length)} failed. Fix the details below, or accept it as it is.` : "Every check passes."}>
            {checks.length > 0 && (
              <ul className="ca-checks">
                {checks.map((c) => (
                  <li key={c.key} data-ok={String(c.ok)}>
                    <span className="ca-checks__icon">
                      <Icon name={c.ok ? "check" : "close"} />
                      <span className="sr-only">{c.ok ? "Passed:" : "Failed:"}</span>
                    </span>
                    <div>
                      <p className="ca-checks__label">{c.label}</p>
                      {c.detail && <p className="ca-checks__detail">{c.detail}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="ca-provenance" id={readHint}>
              <Icon name="sparkles" />
              <span>
                {readByText(x, status, boot.ai.live)}.{x.file_id ? " Read again fills in the details from the file once more and runs the checks." : ""}
              </span>
            </p>
          </Card>

          <Card title="What it says" sub="Correct anything read wrongly. Saving runs the checks again.">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <fieldset className="ca-fieldset" disabled={!edit || busy("read")}>
                <legend className="sr-only">Details of the document</legend>
                <div className="form-grid">
                  <Fact label="What it is">{(fid) => <Select id={fid} value={String(value("kind") ?? "")} options={DOC_KINDS} onChange={(v) => set("kind", v)} />}</Fact>
                  <Fact label="Month">{(fid) => <MonthSelect id={fid} value={String(value("period") ?? "")} onChange={(v) => set("period", v)} today={boot.today} />}</Fact>
                  {showBill ? (
                    <>
                      <Fact label="Supplier or customer" wide>
                        {(fid) => <input id={fid} value={String(value("party") ?? "")} maxLength={200} onChange={(e) => set("party", e.target.value)} />}
                      </Fact>
                      <Fact label="Their GSTIN" hint={g ? (g.ok ? `Valid, registered in ${stateName(g.state)}.` : g.problem) : "15 characters, as printed on the bill."}>
                        {(fid, hid) => <input id={fid} className="ca-code" value={gstin} maxLength={15} spellCheck={false} autoCapitalize="characters" aria-describedby={hid} aria-invalid={g && !g.ok ? true : undefined} onChange={(e) => set("gstin", e.target.value.toUpperCase().replace(/\s/g, ""))} />}
                      </Fact>
                      <Fact label="Invoice no.">{(fid) => <input id={fid} value={String(value("number") ?? "")} maxLength={60} spellCheck={false} onChange={(e) => set("number", e.target.value)} />}</Fact>
                      <Fact label="Invoice date">{(fid) => <input id={fid} type="date" value={String(value("date") ?? "")} onChange={(e) => set("date", e.target.value)} />}</Fact>
                      <Fact label="Total">{(fid) => <MoneyInput id={fid} value={(value("total") as number | null) ?? null} onChange={(v) => set("total", v)} />}</Fact>
                      <div className="ca-amounts">
                        <Fact label="Taxable value">{(fid) => <MoneyInput id={fid} value={(value("taxable") as number | null) ?? null} onChange={(v) => set("taxable", v)} />}</Fact>
                        <Fact label="CGST">{(fid) => <MoneyInput id={fid} value={(value("cgst") as number | null) ?? null} onChange={(v) => set("cgst", v)} />}</Fact>
                        <Fact label="SGST">{(fid) => <MoneyInput id={fid} value={(value("sgst") as number | null) ?? null} onChange={(v) => set("sgst", v)} />}</Fact>
                        <Fact label="IGST">{(fid) => <MoneyInput id={fid} value={(value("igst") as number | null) ?? null} onChange={(v) => set("igst", v)} />}</Fact>
                      </div>
                      {isBill && (
                        <p className="ca-sum" data-ok={typeof total === "number" ? String(Math.abs(sum - total) <= 100) : undefined} aria-live="polite">
                          <Icon name={typeof total === "number" && Math.abs(sum - total) <= 100 ? "check" : "alert"} />
                          Taxable value plus tax is {money(sum)}
                          {typeof total === "number" ? (Math.abs(sum - total) <= 100 ? ", the same as the total." : `, but the total says ${money(total)}.`) : ". Add the total to compare."}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="ca-sum">
                      <Icon name="help" />
                      Not a bill, so there's nothing to add up. Change what it is if it was sorted wrongly.
                    </p>
                  )}
                  <div className="field" data-wide>
                    <More label={showBill ? "More details (cess, place of supply, note)" : "More details (note)"} open={!!(x.cess || x.place || x.note)}>
                      <div className="form-grid">
                        {showBill && (
                          <>
                            <Fact label="Cess">{(fid) => <MoneyInput id={fid} value={(value("cess") as number | null) ?? null} onChange={(v) => set("cess", v)} />}</Fact>
                            <Fact label="Place of supply (state code)" hint={value("place") ? stateName(String(value("place"))) : "Two digits, e.g. 24 for Gujarat."}>
                              {(fid, hid) => <input id={fid} value={String(value("place") ?? "")} maxLength={2} inputMode="numeric" aria-describedby={hid} onChange={(e) => set("place", e.target.value.replace(/\D/g, ""))} />}
                            </Fact>
                          </>
                        )}
                        <Fact label="Note" wide>
                          {(fid) => <input id={fid} value={String(value("note") ?? "")} maxLength={200} onChange={(e) => set("note", e.target.value)} />}
                        </Fact>
                      </div>
                    </More>
                  </div>
                </div>
                {edit && (
                  <div className="ca-form-actions">
                    <p aria-live="polite">{dirty ? "You have changes that aren't saved yet." : "Everything here is saved."}</p>
                    <Button variant="quiet" disabled={!draft || lock} onClick={() => setDraft(null)}>
                      Undo changes
                    </Button>
                    <Button type="submit" disabled={!dirty || (lock && !busy("save"))} busy={busy("save")}>
                      Save details
                    </Button>
                  </div>
                )}
              </fieldset>
            </form>
          </Card>

          {!!x.rows?.length && <RegisterRows doc={x} />}
        </div>
      </div>

      <ConfirmDialog
        open={confirm === "read"}
        onClose={() => setConfirm("")}
        title="Read this document again?"
        body={<p>The details you changed and haven't saved are replaced by what's read from the file.</p>}
        confirmLabel="Read again"
        busy={busy("read")}
        onConfirm={() => void readAgain()}
      />
      <ConfirmDialog
        open={confirm === "leave"}
        onClose={() => setConfirm("")}
        title="Leave without saving?"
        body={<p>You've changed details on this document that aren't saved. Save them first, or open the next one and lose them.</p>}
        confirmLabel="Open the next one"
        onConfirm={() => {
          setConfirm("");
          goNext();
        }}
      />
    </>
  );
}

/** A labelled field whose input gets its id (and hint id) from here. */
function Fact({ label, hint, wide, children }: { label: string; hint?: ReactNode; wide?: boolean; children: (id: string, hintId?: string) => ReactNode }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} id={id} wide={wide}>
      {children(id, hint ? `${id}-hint` : undefined)}
    </Field>
  );
}

type View = { kind: "loading" } | { kind: "none" } | { kind: "text"; text: string } | { kind: "url"; url: string; type: string } | { kind: "error"; message: string };

/** The file itself: text as text, photos as images, PDFs in the browser's viewer. */
function Viewer({ doc }: { doc: Rec<Doc> }) {
  const fileId = doc.data.file_id;
  const [view, setView] = useState<View>({ kind: fileId ? "loading" : "none" });

  useEffect(() => {
    if (!fileId) {
      setView({ kind: "none" });
      return;
    }
    let url = "";
    let gone = false;
    setView({ kind: "loading" });
    (async () => {
      try {
        const res = await fetch(`/api/files/${fileId}`, { credentials: "same-origin" });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error || "Couldn't open the file.");
        }
        const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
        if (type.startsWith("text/") || type === "application/json" || type === "application/xml") {
          const text = await res.text();
          if (!gone) setView({ kind: "text", text });
          return;
        }
        // A local copy, so the browser shows it here rather than downloading it.
        url = URL.createObjectURL(await res.blob());
        if (gone) URL.revokeObjectURL(url);
        else setView({ kind: "url", url, type });
      } catch (err) {
        if (!gone) setView({ kind: "error", message: errorText(err) });
      }
    })();
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [fileId]);

  const name = doc.data.filename || "File";
  const shown = (v: View): ReactNode => {
    switch (v.kind) {
      case "loading":
        return <Loading label="Opening the file" />;
      case "none":
        return (
          <Empty icon="edit" title="Entered by hand">
            <p>There's no file for this document. Someone typed its details in.</p>
          </Empty>
        );
      case "error":
        return (
          <Empty icon="alert" title="The file can't be shown">
            <p>{v.message}</p>
          </Empty>
        );
      case "text":
        return (
          <pre tabIndex={0} aria-label={`Text of ${name}`}>
            {v.text}
          </pre>
        );
      case "url":
        if (v.type === "application/pdf") return <iframe src={v.url} title={name} />;
        if (v.type.startsWith("image/") && !/heic|heif/.test(v.type)) return <img src={v.url} alt={`The document ${name}`} />;
        return (
          <Empty icon="file" title="This kind of file can't be shown here">
            <p>Download it to open it on this computer.</p>
          </Empty>
        );
    }
  };

  return (
    <Card className="ca-viewer" pad={false}>
      <div className="ca-viewer__head">
        <span className="ca-viewer__name">{name}</span>
        {fileId && (
          <a className="btn" data-variant="quiet" data-size="small" href={`/api/files/${fileId}?download=1`} download>
            <span className="btn__label">
              <Icon name="download" />
              Download
            </span>
          </a>
        )}
      </div>
      <div className="ca-viewer__body">{shown(view)}</div>
    </Card>
  );
}

/** Rows read from a sales or purchase register (Excel or CSV). */
function RegisterRows({ doc }: { doc: Doc }) {
  const boot = useBoot();
  const rows = doc.rows ?? [];
  const shown = rows.slice(0, 100);
  return (
    <Card title="Rows from the register" sub={`${num(rows.length)} rows${rows.length > shown.length ? `; the first ${shown.length} are shown` : ""}.`} pad={false}>
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Rows from the register</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Invoice no.</th>
              <th scope="col">Party</th>
              <th scope="col" data-align="end">
                Taxable
              </th>
              <th scope="col" data-align="end">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={i}>
                <td data-label="Date">{r.date ? shortDate(r.date, boot.today) : ""}</td>
                <td data-label="Invoice no.">{r.number}</td>
                <td data-label="Party">{r.party}</td>
                <td data-label="Taxable" data-align="end">
                  <span className="num">{money(r.taxable)}</span>
                </td>
                <td data-label="Total" data-align="end">
                  <span className="num">{money(r.total)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
