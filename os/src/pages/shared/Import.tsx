// Importing an existing list from Excel or CSV: choose the file, match its
// columns to fields (most match themselves), check every row, then import.
// Nothing is saved until the last step, and rows with problems are listed.

import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { entity, protectedOf } from "../../../shared/entities.ts";
import type { FieldDef } from "../../../shared/schema.ts";
import { parseRupees } from "../../../shared/format.ts";
import { post } from "../../lib/api.ts";
import { readSheet, toIsoDate, type Sheet } from "../../lib/sheet.ts";
import { useAction } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { Button, Card, Empty, Explained, Note, PageHead } from "../../components/ui.tsx";
import { Select } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** A pseudo-field for a client's first GSTIN (their GSTINs are a list). */
const GSTIN_FIELD: FieldDef = { key: "__gstin", label: "GSTIN", type: "text" };

function importable(product: string, name: string): FieldDef[] {
  const def = entity(name);
  if (!def) return [];
  const blocked = new Set(protectedOf(product, name));
  const fields = def.fields.filter((f) => !f.hidden && !f.readOnly && !blocked.has(f.key) && !["json", "items", "ref", "user"].includes(f.type));
  return name === "client" ? [...fields, GSTIN_FIELD] : fields;
}

function convert(f: FieldDef, raw: string): unknown {
  const s = raw.trim();
  if (!s) return undefined;
  switch (f.type) {
    case "money":
      return parseRupees(s) ?? s;
    case "number":
    case "percent":
      return Number(s.replace(/[,%]/g, ""));
    case "date":
      return toIsoDate(s) ?? s;
    case "datetime": {
      const [d, t] = s.split(/[ T]/);
      return `${toIsoDate(d ?? "") ?? d}T${(t ?? "00:00").slice(0, 5)}`;
    }
    case "boolean":
      return /^(yes|y|true|1|haan)$/i.test(s);
    case "select":
      return f.options?.find((o) => norm(o.value) === norm(s) || norm(o.label) === norm(s))?.value ?? s;
    case "multiselect":
      return s
        .split(/[;,|]/)
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => f.options?.find((o) => norm(o.value) === norm(x) || norm(o.label) === norm(x))?.value ?? x);
    case "tags":
      return s
        .split(/[;,|]/)
        .map((x) => x.trim())
        .filter(Boolean);
    default:
      return s;
  }
}

export function Import() {
  const { entity: name = "" } = useParams();
  const [params] = useSearchParams();
  const def = entity(name);
  const can = useCan();
  const toast = useToast();
  const product = useBoot().product;
  const fields = useMemo(() => importable(product, name), [product, name]);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [fileName, setFileName] = useState("");
  const [map, setMap] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<{ ok: number; errors: { row: number; field: string; message: string }[]; total: number } | null>(null);
  const [done, setDone] = useState<{ created: number; errors: { row: number; field: string; message: string }[]; total: number } | null>(null);
  const defaults = useMemo(() => Object.fromEntries([...params.entries()].filter(([k]) => def?.fields.some((f) => f.key === k))), [params, def]);

  const rows = useMemo(() => {
    if (!sheet) return [];
    return sheet.rows.map((r) => {
      const out: Record<string, unknown> = {};
      for (const [i, key] of Object.entries(map)) {
        if (!key) continue;
        if (key === "__gstin") {
          const g = (r[Number(i)] ?? "").trim().toUpperCase();
          if (g) out.gstins = [{ gstin: g, trade_name: "", filing: "monthly" }];
          continue;
        }
        const f = fields.find((x) => x.key === key)!;
        const v = convert(f, r[Number(i)] ?? "");
        if (v !== undefined) out[key] = v;
      }
      return out;
    });
  }, [sheet, map, fields]);

  const check = useAction(() => post<NonNullable<typeof checked>>(`/import/${name}`, { rows, dryRun: true, defaults }));
  const run = useAction(() => post<NonNullable<typeof done>>(`/import/${name}`, { rows, defaults }));

  if (!def || !fields.length)
    return (
      <>
        <PageHead title="Import" />
        <Empty title="This list can't be imported">Choose an import from Settings, Data.</Empty>
      </>
    );
  if (!can(def.module === "settings" || def.module === "team" ? "settings" : def.module, "edit"))
    return (
      <>
        <PageHead title={`Import ${def.plural.toLowerCase()}`} />
        <Note>Your role can't add {def.plural.toLowerCase()}.</Note>
      </>
    );

  const required = fields.filter((f) => f.required);
  const missing = required.filter((f) => !Object.values(map).includes(f.key));
  const labelOf = (key: string) => fields.find((f) => f.key === key)?.label ?? key;
  const template = `\uFEFF${fields.map((f) => `"${f.label}"`).join(",")}\n`;

  const choose = async (file: File) => {
    setError(null);
    setChecked(null);
    setDone(null);
    try {
      const s = await readSheet(file);
      setSheet(s);
      setFileName(file.name);
      // Columns match fields by name, so most need no choosing.
      const auto: Record<number, string> = {};
      const used = new Set<string>();
      s.headers.forEach((h, i) => {
        const n = norm(h);
        const f = fields.find((x) => !used.has(x.key) && (norm(x.label) === n || norm(x.key) === n || (n.includes("mobile") && x.type === "phone") || (n.includes("phone") && x.type === "phone") || (n === "email" && x.type === "email")));
        if (f) {
          auto[i] = f.key;
          used.add(f.key);
        }
      });
      setMap(auto);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read that file.");
    }
  };

  return (
    <>
      <PageHead
        back={{ to: "/settings/data", label: "Settings" }}
        title={`Import ${def.plural.toLowerCase()}`}
        sub="Bring your existing list from Excel or a CSV file. You'll match its columns and see any problems before anything is saved."
      />
      <ol className="steps" aria-label="Import steps">
        {["Choose the file", "Match the columns", "Check and import"].map((s, i) => {
          const step = done ? 3 : sheet ? (checked ? 2 : 1) : 0;
          return (
            <li key={s} data-state={i < step ? "done" : i === step ? "now" : "next"} aria-current={i === step ? "step" : undefined}>
              <span className="steps__n">{i < step ? <Icon name="check" /> : i + 1}</span>
              {s}
            </li>
          );
        })}
      </ol>

      <Card title="1. Choose the file" sub={sheet ? `${fileName}: ${sheet.rows.length} rows` : "Excel (.xlsx) or CSV, with the column names in the first row."}>
        <div className="import-pick">
          <label className="btn" data-variant={sheet ? "secondary" : "primary"}>
            <span className="btn__label">
              <Icon name="upload" />
              {sheet ? "Choose another file" : "Choose a file"}
            </span>
            <input type="file" className="sr-only" accept=".xlsx,.csv,text/csv" onChange={(e) => e.target.files?.[0] && void choose(e.target.files[0])} />
          </label>
          <Explained why="A blank sheet with the right column names, if you'd rather fill one in.">
            {(db) => (
              <a className="btn" data-variant="quiet" aria-describedby={db} href={`data:text/csv;charset=utf-8,${encodeURIComponent(template)}`} download={`${def.plural.toLowerCase().replace(/\s+/g, "-")}-template.csv`}>
                <span className="btn__label">
                  <Icon name="download" />
                  Download a blank template
                </span>
              </a>
            )}
          </Explained>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </Card>

      {sheet && (
        <Card title="2. Match the columns" sub="Each column in your file goes into one field. Columns you don't need can be left out.">
          <div className="import-map">
            {sheet.headers.map((h, i) => (
              <div key={i} className="import-map__row">
                <div>
                  <p className="list__title">{h}</p>
                  <p className="muted small">e.g. {sheet.rows.slice(0, 3).map((r) => r[i]).filter(Boolean).join(", ") || "empty"}</p>
                </div>
                <Icon name="arrowRight" />
                <Select
                  id={`map-${i}`}
                  value={map[i] ?? ""}
                  placeholder="Leave it out"
                  options={fields.filter((f) => f.key === map[i] || !Object.values(map).includes(f.key)).map((f) => ({ value: f.key, label: f.required ? `${f.label} (needed)` : f.label }))}
                  onChange={(v) => (setMap({ ...map, [i]: v }), setChecked(null))}
                />
              </div>
            ))}
          </div>
          {missing.length > 0 && <Note tone="warn">Every row needs {missing.map((f) => f.label.toLowerCase()).join(" and ")}. Choose the column it's in.</Note>}
        </Card>
      )}

      {sheet && (
        <Card title="3. Check and import" sub="Checking reads every row the way saving would, without saving anything.">
          {done ? (
            <>
              <Note tone={done.errors.length ? "warn" : "good"}>
                Imported {done.created} of {done.total} rows.
                {done.errors.length ? ` ${done.errors.length} couldn't be saved; they're listed below.` : ""}
              </Note>
              <p>
                <Link to={`/${def.module === "patients" ? "patients" : def.module === "clients" ? "clients" : def.module === "vendors" ? "vendors" : ""}`}>Go to {def.plural.toLowerCase()}</Link>
              </p>
            </>
          ) : checked ? (
            <Note tone={checked.errors.length ? "warn" : "good"}>
              {checked.ok} of {checked.total} rows are ready to import.
              {checked.errors.length ? ` ${checked.errors.length} have problems: fix them in the file and choose it again, or import the rest.` : ""}
            </Note>
          ) : null}
          {(checked?.errors.length || done?.errors.length) ? (
            <ul className="list">
              {(done?.errors ?? checked!.errors).slice(0, 50).map((e, i) => (
                <li key={i}>
                  <span className="time">Row {e.row + 1}</span>
                  <span className="list__main">
                    <span className="list__title">{labelOf(e.field)}</span>
                    <span className="list__sub">{e.message}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {!done && (
            <div className="form-actions">
              <Button disabled={missing.length > 0} busy={check.isPending} onClick={() => void check.mutateAsync(undefined).then(setChecked, (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't check it.", "error"))}>
                Check the rows
              </Button>
              <Button variant="primary" disabled={!checked || checked.ok === 0} busy={run.isPending} onClick={() => void run.mutateAsync(undefined).then(setDone, (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't import it.", "error"))}>
                Import {checked ? checked.ok : ""} rows
              </Button>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
