// Reading spreadsheets in the browser, for imports: CSV, and the first sheet
// of an Excel (.xlsx) file. An .xlsx file is a zip of XML; the browser's own
// DecompressionStream unzips it, so no library is needed. Old .xls files
// aren't supported (save them as .xlsx or CSV).

export interface Sheet {
  headers: string[];
  rows: string[][];
}

export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const t = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]!;
    if (quoted) {
      if (ch === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") (row.push(cell), (cell = ""));
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      row.push(cell);
      out.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) (row.push(cell), out.push(row));
  return out.filter((r) => r.some((c) => c.trim()));
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate-raw");
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The files inside a zip, by name (only the ones asked for). */
async function unzip(buf: ArrayBuffer, want: (name: string) => boolean): Promise<Record<string, string>> {
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  // The central directory lists every file with its real sizes.
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("That doesn't look like an Excel file.");
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const out: Record<string, string> = {};
  const dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!want(name)) continue;
    const lNameLen = view.getUint16(local + 26, true);
    const lExtraLen = view.getUint16(local + 28, true);
    const start = local + 30 + lNameLen + lExtraLen;
    const raw = bytes.subarray(start, start + size);
    out[name] = dec.decode(method === 0 ? raw : await inflate(raw));
  }
  return out;
}

const colIndex = (ref: string) => {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? "A";
  return [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
};

export async function parseXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const files = await unzip(buf, (n) => n === "xl/sharedStrings.xml" || n === "xl/workbook.xml" || /^xl\/worksheets\/sheet\d+\.xml$/.test(n) || n === "xl/_rels/workbook.xml.rels" || n === "xl/styles.xml");
  const parser = new DOMParser();
  const strings: string[] = [];
  if (files["xl/sharedStrings.xml"]) {
    const doc = parser.parseFromString(files["xl/sharedStrings.xml"], "application/xml");
    for (const si of Array.from(doc.getElementsByTagName("si"))) strings.push(Array.from(si.getElementsByTagName("t")).map((t) => t.textContent ?? "").join(""));
  }
  // Which cell styles are dates (so serial numbers become dates).
  const dateStyles = new Set<number>();
  if (files["xl/styles.xml"]) {
    const doc = parser.parseFromString(files["xl/styles.xml"], "application/xml");
    const custom = new Map<number, string>();
    for (const f of Array.from(doc.getElementsByTagName("numFmt"))) custom.set(Number(f.getAttribute("numFmtId")), f.getAttribute("formatCode") ?? "");
    const xfs = doc.getElementsByTagName("cellXfs")[0];
    Array.from(xfs?.getElementsByTagName("xf") ?? []).forEach((xf, i) => {
      const id = Number(xf.getAttribute("numFmtId"));
      if ((id >= 14 && id <= 22) || (custom.get(id) ?? "").match(/[dmy]{2}/i)) dateStyles.add(i);
    });
  }
  const sheetName = Object.keys(files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  if (!sheetName) throw new Error("There's no sheet in that file.");
  const doc = parser.parseFromString(files[sheetName]!, "application/xml");
  const rows: string[][] = [];
  for (const r of Array.from(doc.getElementsByTagName("row"))) {
    const row: string[] = [];
    for (const c of Array.from(r.getElementsByTagName("c"))) {
      const i = colIndex(c.getAttribute("r") ?? "A1");
      const type = c.getAttribute("t");
      const v = c.getElementsByTagName("v")[0]?.textContent ?? "";
      let text = v;
      if (type === "s") text = strings[Number(v)] ?? "";
      else if (type === "inlineStr") text = Array.from(c.getElementsByTagName("t")).map((t) => t.textContent ?? "").join("");
      else if (type === "b") text = v === "1" ? "TRUE" : "FALSE";
      else if (v && dateStyles.has(Number(c.getAttribute("s"))) && /^\d+(\.\d+)?$/.test(v)) {
        const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(v)) * 86_400_000);
        text = d.toISOString().slice(0, 10);
      }
      row[i] = text;
    }
    rows.push(Array.from({ length: row.length }, (_, i) => row[i] ?? ""));
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

export async function readSheet(file: File): Promise<Sheet> {
  const name = file.name.toLowerCase();
  let rows: string[][];
  if (name.endsWith(".xlsx")) rows = await parseXlsx(await file.arrayBuffer());
  else if (name.endsWith(".csv") || name.endsWith(".txt") || file.type.startsWith("text/")) rows = parseCsv(await file.text());
  else if (name.endsWith(".xls")) throw new Error("Old .xls files can't be read. In Excel, save it as .xlsx or CSV and choose it again.");
  else throw new Error("Choose an Excel (.xlsx) or CSV file.");
  if (rows.length < 2) throw new Error("The file needs a header row and at least one row of data.");
  const width = Math.max(...rows.map((r) => r.length));
  const headers = Array.from({ length: width }, (_, i) => (rows[0]![i] ?? "").trim() || `Column ${i + 1}`);
  return { headers, rows: rows.slice(1).map((r) => Array.from({ length: width }, (_, i) => (r[i] ?? "").trim())) };
}

/** "31/10/2026", "31-10-26", "2026-10-31", "31 Oct 2026" → "2026-10-31". */
export function toIsoDate(s: string): string | null {
  const t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(t);
  if (m) {
    const y = m[3]!.length === 2 ? `20${m[3]}` : m[3]!;
    return `${y}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  }
  m = /^(\d{1,2})\s+([a-z]{3})[a-z]*\s+(\d{4})$/i.exec(t);
  if (m) {
    const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const mi = months.indexOf(m[2]!.toLowerCase());
    if (mi >= 0) return `${m[3]}-${String(mi + 1).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  }
  return null;
}
