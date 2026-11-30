// CA OS: clients, the compliance calendar with partner sign-off, documents
// (upload links, reading, checks), GST month-end (registers, the GSTR-2B
// match, Tally export), notices and the DSC register. It never files a
// return: people do that on the government portals.

import { Hono } from "hono";
import type { Rec } from "../shared/schema.ts";
import { DOC_KINDS } from "../shared/entities.ts";
import { dueBetween } from "../shared/compliance.ts";
import { allPass, docChecks, PURCHASE_KINDS, type Check, type DocLike } from "../shared/checks.ts";
import { parse2b, reconcile, type BookEntry, type TwoBEntry } from "../shared/recon.ts";
import { DEFAULT_LEDGERS, registerCsv, tallyXml, type TallyLedgers, type TallyVoucher } from "../shared/tally.ts";
import { addDays, addMonths, lastDayOfMonth } from "../shared/dates.ts";
import { isAdmin } from "../shared/products.ts";
import { bulkInsert, createRec, getSetting, listAll, listRecs, mustGet, updateRec } from "./db.ts";
import { need, product, todayOf, type AppEnv } from "./context.ts";
import type { Env } from "./env.ts";
import { bad, body, HttpError, nowIso } from "./http.ts";
import { aiLive, docTask, fileToText, noticeTask, runTask } from "./ai.ts";
import { attachFile, fileBytes, saveFile, toBase64 } from "./files.ts";
import { linkToken } from "./guards.ts";
import { originOf } from "./settings.ts";
import { linkConversation, modeFor, queueItem, respond, say, type Conv, type Reply } from "./messaging.ts";
import { dueOf, invoiceLink, type Inv } from "./billing.ts";
import type { Hooks } from "./hooks.ts";
import { formatDate, formatMonth } from "../shared/dates.ts";
import { money, phone as phoneText } from "../shared/format.ts";
import { brandOf, firstName } from "./settings.ts";
import { runAction } from "./assistant.ts";
import { sendBatch, type Outgoing } from "./queue.ts";
import type { FileRow } from "./files.ts";
import type { IncomingMessage, JobDef } from "./products.ts";

export interface Client {
  code: string;
  name: string;
  kind: string;
  pan: string;
  gstins: { id: string; gstin: string; trade_name: string; filing: string }[];
  tan: string;
  cin: string;
  contact: string;
  phone: string;
  email: string;
  language: string;
  services: string[];
  audit: boolean;
  fee: number | null;
  assignee: string;
  group: string;
  address: string;
  notes: string;
  portal_key: string;
  status: string;
}

export interface Comp {
  client_id: string;
  client_name: string;
  form: string;
  service: string;
  period: string;
  gstin: string;
  due: string;
  assignee: string;
  status: string;
  reviewed_by: string;
  filed_on: string;
  ack: string;
  notes: string;
}

export interface Doc {
  client_id: string;
  client_name: string;
  period: string;
  filename: string;
  file_id: string;
  source: string;
  kind: string;
  party: string;
  gstin: string;
  number: string;
  date: string;
  place: string;
  taxable: number | null;
  cgst: number | null;
  sgst: number | null;
  igst: number | null;
  cess: number | null;
  total: number | null;
  rows: RegisterRow[] | null;
  confidence: number | null;
  checks: Check[] | null;
  read_by: string;
  note: string;
  status: string;
}

export interface RegisterRow {
  date: string;
  number: string;
  party: string;
  gstin: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  total: number;
}

export interface Notice {
  client_id: string;
  client_name: string;
  authority: string;
  form: string;
  ref_no: string;
  period: string;
  issued_on: string;
  due_on: string;
  demand: number | null;
  text: string;
  summary: Record<string, unknown> | null;
  assignee: string;
  status: string;
}

const DOC_KIND_VALUES = DOC_KINDS.map((k) => k.value);
const OPEN = ["pending", "waiting", "in_progress", "review", "approved"];

/** Documents sent in the first 20 days of a month are usually for the month before. */
export const periodFor = (today: string) => (Number(today.slice(8, 10)) <= 20 ? addMonths(`${today.slice(0, 7)}-01`, -1).slice(0, 7) : today.slice(0, 7));

export async function clientByPhone(env: Env, phone: string): Promise<Rec<Client> | null> {
  const row = await env.DB.prepare("SELECT id FROM records WHERE entity = 'client' AND deleted_at IS NULL AND json_extract(data, '$.phone') = ? ORDER BY updated_at DESC LIMIT 1").bind(phone).first<{ id: string }>();
  return row ? mustGet<Client>(env.DB, row.id, "client") : null;
}

const ownGstins = (c: Rec<Client>) => (c.data.gstins ?? []).map((g) => g.gstin.toUpperCase()).filter(Boolean);

const toDocLike = (d: Rec<Doc>): DocLike => ({ id: d.id, kind: d.data.kind || null, party: d.data.party, gstin: d.data.gstin || null, number: d.data.number || null, date: d.data.date || null, taxable: d.data.taxable, cgst: d.data.cgst, sgst: d.data.sgst, igst: d.data.igst, cess: d.data.cess, total: d.data.total, filename: d.data.filename, status: d.status });

async function checksFor(env: Env, doc: Rec<Doc>): Promise<Check[]> {
  const client = await mustGet<Client>(env.DB, doc.data.client_id, "client");
  const others = await listAll<Doc>(env.DB, "doc", { parent: doc.data.client_id });
  return docChecks(toDocLike(doc), { own: ownGstins(client), period: doc.data.period, others: others.map(toDocLike) });
}

/**
 * Reads a document: the file's text (or image, when AI is on) goes to the
 * document task; the answer is checked; the bill is accepted on its own only
 * when the workflow runs "Within limits" and every check passes.
 */
export async function readDocument(env: Env, docId: string, by: string | null): Promise<Rec<Doc>> {
  const doc = await mustGet<Doc>(env.DB, docId, "doc");
  const client = await mustGet<Client>(env.DB, doc.data.client_id, "client");
  let text: string | undefined;
  let image: { type: string; base64: string } | undefined;
  const f = doc.data.file_id ? await fileBytes(env, doc.data.file_id) : null;
  if (f) {
    if (f.row.type.startsWith("text/")) text = new TextDecoder().decode(f.bytes).slice(0, 20_000);
    else if (f.row.type.startsWith("image/")) {
      if (aiLive(env) && f.bytes.byteLength < 4_000_000) image = { type: f.row.type, base64: toBase64(f.bytes) };
    } else text = (await fileToText(env, f.row.name, new Blob([f.bytes], { type: f.row.type }))) ?? undefined;
  }
  if (!text && !image) {
    const detail = aiLive(env) ? "This file couldn't be read. Fill in the details from the file." : "AI is off on this install, so a person fills in the details from the file.";
    return updateRec<Doc>(env.DB, "doc", docId, { status: "needs_review", read_by: "nobody", checks: [{ key: "read", ok: false, label: "Read", detail }] }, { user: by, quiet: true });
  }
  const r = await runTask(env, docTask, { text, image, own: ownGstins(client) });
  const x = r.out;
  const patch: Record<string, unknown> = {
    kind: x.kind && DOC_KIND_VALUES.includes(x.kind) ? x.kind : doc.data.kind || "",
    party: (x.party ?? "").slice(0, 200),
    gstin: (x.gstin ?? "").toUpperCase().slice(0, 15),
    number: (x.number ?? "").slice(0, 60),
    date: x.date && /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : "",
    taxable: x.taxable,
    cgst: x.cgst,
    sgst: x.sgst,
    igst: x.igst,
    total: x.total,
    confidence: Math.round((x.confidence ?? 0) * 100) / 100,
    read_by: r.provider === "model" ? (r.model ?? "model") : "rules",
  };
  // A bill's own date decides its month, when it's a recent one.
  const today = todayOf(env);
  if (typeof patch.date === "string" && patch.date && patch.date <= today && patch.date >= addMonths(`${today.slice(0, 7)}-01`, -3)) patch.period = patch.date.slice(0, 7);
  const draft = { ...doc, data: { ...doc.data, ...patch } as Doc };
  const checks = await checksFor(env, draft);
  const mode = await modeFor(env, "documents");
  const status = mode === "auto" && allPass(checks) && (x.confidence ?? 0) >= 0.8 ? "accepted" : "needs_review";
  return updateRec<Doc>(env.DB, "doc", docId, { ...patch, checks, status }, { user: by, quiet: true });
}

/** Saves uploaded files as documents for a client and month; reading happens after. */
export async function addDocuments(env: Env, o: { client: Rec<Client>; period: string; files: File[]; source: string; by: string | null; note?: string }): Promise<Rec<Doc>[]> {
  if (!/^\d{4}-\d{2}$/.test(o.period)) throw bad("Choose the month these are for.", "period");
  if (!o.files.length) throw bad("Choose at least one file.", "files");
  if (o.files.length > 40) throw bad("Send 40 files or fewer at a time.", "files");
  const out: Rec<Doc>[] = [];
  for (const file of o.files) {
    const saved = await saveFile(env, { name: file.name, type: file.type || guessType(file.name), bytes: await file.arrayBuffer(), entity: "doc", by: o.by });
    const doc = await createRec<Doc>(env.DB, "doc", { client_id: o.client.id, client_name: o.client.data.name, period: o.period, filename: saved.name, file_id: saved.id, source: o.source, status: "new", note: o.note ?? "" }, { user: o.by });
    await attachFile(env, saved.id, "doc", doc.id);
    out.push(doc);
  }
  return out;
}

export function guessType(name: string): string {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  const types: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", csv: "text/csv", txt: "text/plain", xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", json: "application/json", xml: "text/xml" };
  return types[ext] ?? "application/octet-stream";
}

export async function portalLink(env: Env, client: Rec<Client>): Promise<string | null> {
  if (!client.data.portal_key || !env.LINK_SECRET || env.LINK_SECRET.length < 16) return null;
  return `${await originOf(env)}/p/portal/${await linkToken(env, "portal", client.id, client.data.portal_key)}`;
}

export const randomKey = () => [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 12);

/** Makes sure a client has a portal key, so their upload link works. */
export async function ensurePortal(env: Env, client: Rec<Client>, by: string | null, rotate = false): Promise<Rec<Client>> {
  if (client.data.portal_key && !rotate) return client;
  return updateRec<Client>(env.DB, "client", client.id, { portal_key: randomKey() }, { user: by });
}

/** Adds the due dates for the coming months (never twice: ids are stable). */
export async function generateCompliance(env: Env, o: { months?: number; from?: string; clientId?: string } = {}): Promise<number> {
  const clients = o.clientId ? [await mustGet<Client>(env.DB, o.clientId, "client")] : await listAll<Client>(env.DB, "client", { status: ["active"] });
  const ym = o.from ?? todayOf(env).slice(0, 7);
  const items = clients.flatMap((cl) =>
    dueBetween({ id: cl.id, name: cl.data.name, kind: cl.data.kind, services: cl.data.services, gstins: cl.data.gstins, tan: cl.data.tan, audit: cl.data.audit, assignee: cl.data.assignee }, ym, o.months ?? 3).map((d) => ({
      entity: "compliance",
      id: d.id,
      data: { client_id: cl.id, client_name: cl.data.name, form: d.form, service: d.service, period: d.period, gstin: d.gstin ?? "", due: d.due, assignee: cl.data.assignee ?? "", status: "pending" },
    })),
  );
  const existing = new Set<string>();
  for (let i = 0; i < items.length; i += 90) {
    const ids = items.slice(i, i + 90).map((x) => x.id);
    const rows = await env.DB.prepare(`SELECT id FROM records WHERE id IN (${ids.map(() => "?").join(",")})`)
      .bind(...ids)
      .all<{ id: string }>();
    for (const r of rows.results) existing.add(r.id);
  }
  const fresh = items.filter((x) => !existing.has(x.id));
  if (fresh.length) await bulkInsert(env.DB, fresh);
  return fresh.length;
}

async function signoffOn(env: Env): Promise<boolean> {
  return (await getSetting<{ signoff: boolean }>(env.DB, "firm", { signoff: true })).signoff !== false;
}

export const caHooks: Record<string, Hooks> = {
  compliance: {
    update: async (env, id, patch, u) => {
      const next = { ...patch };
      if ("status" in patch) {
        const cur = await mustGet<Comp>(env.DB, id, "compliance");
        const admin = isAdmin(product(env), u.role);
        const s = String(patch.status);
        if (s === "approved" && !admin) throw new HttpError(403, "Only a partner can sign this off.");
        if (s === "filed" && !admin && cur.data.status !== "approved" && (await signoffOn(env))) throw new HttpError(409, "A partner signs this off before it's filed. Move it to For partner review.");
        if (s === "approved") next.reviewed_by = u.id;
        if (s === "filed" && !patch.filed_on && !cur.data.filed_on) next.filed_on = todayOf(env);
      }
      return updateRec(env.DB, "compliance", id, next, { user: u.id });
    },
  },
  client: {
    create: async (env, data, u) => {
      const cl = await createRec<Client>(env.DB, "client", { ...data, portal_key: randomKey() }, { user: u.id });
      if (cl.data.status === "active") await generateCompliance(env, { clientId: cl.id });
      return cl;
    },
    update: async (env, id, patch, u) => {
      const cl = await updateRec<Client>(env.DB, "client", id, patch, { user: u.id });
      if (("services" in patch || "gstins" in patch || "kind" in patch || "audit" in patch) && cl.data.status === "active") await generateCompliance(env, { clientId: cl.id });
      return cl;
    },
  },
  doc: {
    // A person's corrections are checked again straight away.
    update: async (env, id, patch, u) => {
      const doc = await updateRec<Doc>(env.DB, "doc", id, patch, { user: u.id });
      const keys = ["kind", "party", "gstin", "number", "date", "taxable", "cgst", "sgst", "igst", "cess", "total", "period"];
      if (!keys.some((k) => k in patch)) return doc;
      return updateRec<Doc>(env.DB, "doc", id, { checks: await checksFor(env, doc) }, { user: u.id, quiet: true });
    },
  },
};

// ---------- GST month-end ----------

type Voucher = TallyVoucher & { id: string; kind: string; status: string; filename: string; checks: Check[]; doc_id: string };

function voucherOf(d: Rec<Doc>): Voucher {
  const sign = d.data.kind === "credit_note" ? -1 : 1;
  const v = (n: number | null) => sign * (n ?? 0);
  return {
    id: d.id,
    doc_id: d.id,
    kind: d.data.kind,
    status: d.status ?? "new",
    filename: d.data.filename,
    checks: d.data.checks ?? [],
    date: d.data.date || `${d.data.period}-01`,
    number: d.data.number || "(no number)",
    party: d.data.party || "(no name)",
    gstin: d.data.gstin || "",
    taxable: v(d.data.taxable),
    cgst: v(d.data.cgst),
    sgst: v(d.data.sgst),
    igst: v(d.data.igst),
    cess: v(d.data.cess),
    total: v(d.data.total),
  };
}

const zero = { taxable: 0, cgst: 0, sgst: 0, igst: 0, cess: 0, total: 0, count: 0 };
const sumOf = (vs: TallyVoucher[]) => vs.reduce((s, v) => ({ taxable: s.taxable + v.taxable, cgst: s.cgst + v.cgst, sgst: s.sgst + v.sgst, igst: s.igst + v.igst, cess: s.cess + v.cess, total: s.total + v.total, count: s.count + 1 }), { ...zero });
const taxOf = (t: { cgst: number; sgst: number; igst: number; cess: number }) => t.cgst + t.sgst + t.igst + t.cess;

export async function gstr2bFor(env: Env, clientId: string, period: string) {
  const all = await listAll<{ period: string; gstin: string; filename: string; entries: TwoBEntry[] }>(env.DB, "gstr2b", { parent: clientId });
  return all.find((r) => r.data.period === period) ?? null;
}

export async function monthEnd(env: Env, clientId: string, period: string) {
  const client = await mustGet<Client>(env.DB, clientId, "client");
  const docs = (await listAll<Doc>(env.DB, "doc", { parent: clientId })).filter((d) => d.data.period === period && d.status !== "rejected");
  const purchase = docs.filter((d) => PURCHASE_KINDS.includes(d.data.kind) && (d.data.kind !== "expense" || !!d.data.gstin)).map(voucherOf);
  const fromRegisters: Voucher[] = docs
    .filter((d) => d.data.kind === "sales_register" && Array.isArray(d.data.rows))
    .flatMap((d) => (d.data.rows ?? []).map((r, i) => ({ ...r, id: `${d.id}:${i}`, doc_id: d.id, kind: "sales_invoice", status: d.status ?? "new", filename: d.data.filename, checks: [] })));
  const sales = [...docs.filter((d) => d.data.kind === "sales_invoice").map(voucherOf), ...fromRegisters];
  const twob = await gstr2bFor(env, clientId, period);
  const books: BookEntry[] = purchase.map((v) => ({ id: v.id, gstin: v.gstin, party: v.party, number: v.number, date: v.date, taxable: v.taxable, igst: v.igst, cgst: v.cgst, sgst: v.sgst, cess: v.cess, total: v.total, credit: v.kind === "credit_note" }));
  const recon = twob ? reconcile(books, twob.data.entries ?? []) : null;
  const totals = { purchase: sumOf(purchase), sales: sumOf(sales) };
  const itc = recon ? recon.summary.itc2b : taxOf(totals.purchase);
  return {
    client: { id: client.id, name: client.data.name, gstins: client.data.gstins, code: client.data.code },
    period,
    purchase,
    sales,
    totals,
    pending: docs.filter((d) => d.status === "new" || d.status === "needs_review").length,
    others: docs.filter((d) => !PURCHASE_KINDS.includes(d.data.kind) && d.data.kind !== "sales_invoice" && d.data.kind !== "sales_register").map((d) => ({ id: d.id, filename: d.data.filename, kind: d.data.kind, status: d.status })),
    twob: twob ? { id: twob.id, filename: twob.data.filename, gstin: twob.data.gstin, count: (twob.data.entries ?? []).length, uploaded: twob.updated_at } : null,
    recon,
    // An estimate for the partner: output tax less the credit GSTR-2B supports.
    estimate: { output: taxOf(totals.sales), itc, payable: Math.max(0, taxOf(totals.sales) - itc) },
  };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "client";

export const ca = new Hono<AppEnv>();

/** The partner's morning. */
ca.get("/today", async (c) => {
  const u = need(c, "dashboard");
  const today = todayOf(c.env);
  const week = addDays(today, 7);
  const db = c.env.DB;
  const [dueSoon, overdue, review, docsReview, docsNew, notices, dsc, unpaid, clients] = await Promise.all([
    listAll<Comp>(db, "compliance", { from: today, to: week, status: OPEN, sort: "day" }),
    listAll<Comp>(db, "compliance", { to: addDays(today, -1), status: OPEN, sort: "day" }),
    listAll<Comp>(db, "compliance", { status: ["review"], sort: "day" }),
    listAll<Doc>(db, "doc", { status: ["needs_review"] }),
    listRecs(db, "doc", { status: ["new"], limit: 1 }),
    listAll<Notice>(db, "notice", { status: ["open", "drafting"], sort: "day" }),
    listAll<{ holder: string; client_name: string; expires_on: string; location: string }>(db, "dsc", { to: addDays(today, 30), sort: "day" }),
    listAll<Inv>(db, "invoice", { status: ["issued", "part_paid"] }),
    listRecs(db, "client", { status: ["active"], limit: 1 }),
  ]);
  const byClient: Record<string, { client_id: string; client_name: string; n: number }> = {};
  for (const d of docsReview) (byClient[d.data.client_id] ??= { client_id: d.data.client_id, client_name: d.data.client_name, n: 0 }).n++;
  return c.json({
    today,
    dueSoon,
    overdue,
    review,
    mine: [...overdue, ...dueSoon].filter((x) => x.data.assignee === u.id).slice(0, 12),
    docs: { needsReview: docsReview.length, new: docsNew.total, byClient: Object.values(byClient).sort((a, b) => b.n - a.n).slice(0, 8) },
    notices: notices.slice(0, 10),
    dsc: dsc.slice(0, 10),
    unpaid: { count: unpaid.length, total: unpaid.reduce((s, i) => s + dueOf(i), 0) },
    waiting: [...dueSoon, ...overdue].filter((x) => x.data.status === "waiting").length,
    clients: clients.total,
  });
});

/** One month of the compliance calendar, with anything still open from before. */
ca.get("/compliance", async (c) => {
  need(c, "compliance");
  const month = /^\d{4}-\d{2}$/.test(c.req.query("month") ?? "") ? c.req.query("month")! : todayOf(c.env).slice(0, 7);
  const [items, carried] = await Promise.all([
    listAll<Comp>(c.env.DB, "compliance", { from: `${month}-01`, to: lastDayOfMonth(month), sort: "day" }),
    listAll<Comp>(c.env.DB, "compliance", { to: addDays(`${month}-01`, -1), status: OPEN, sort: "day" }),
  ]);
  const counts: Record<string, number> = {};
  for (const i of items) counts[i.data.status] = (counts[i.data.status] ?? 0) + 1;
  return c.json({ month, items, carried, counts });
});

ca.post("/compliance/generate", async (c) => {
  need(c, "compliance", "edit");
  const { months } = await body<{ months?: number }>(c.req.raw, 500);
  const n = await generateCompliance(c.env, { months: Math.min(Math.max(Number(months) || 3, 1), 12) });
  return c.json({ added: n });
});

/** Change several due items at once (e.g. mark all GSTR-1s waiting on clients). */
ca.post("/compliance/bulk", async (c) => {
  const u = need(c, "compliance", "edit");
  const { ids, status } = await body<{ ids?: string[]; status?: string }>(c.req.raw, 40_000);
  if (!Array.isArray(ids) || !ids.length) throw bad("Choose some items first.");
  if (!status) throw bad("Choose the new status.", "status");
  let done = 0;
  for (const id of ids.slice(0, 300)) {
    await caHooks.compliance!.update!(c.env, id, { status }, u);
    done++;
  }
  return c.json({ updated: done });
});

/** Everything about one client, for their page. */
ca.get("/clients/:id", async (c) => {
  need(c, "clients");
  const id = c.req.param("id");
  const client = await mustGet<Client>(c.env.DB, id, "client");
  const today = todayOf(c.env);
  const db = c.env.DB;
  const [compliance, docs, notices, dscs, tasks, invoices, time, conv, twobs] = await Promise.all([
    listAll<Comp>(db, "compliance", { parent: id, from: addDays(today, -120), sort: "day" }),
    listAll<Doc>(db, "doc", { parent: id }),
    listAll<Notice>(db, "notice", { parent: id }),
    listAll(db, "dsc", { parent: id }),
    listAll(db, "task", { parent: id, sort: "day" }),
    listAll<Inv>(db, "invoice", { parent: id, sort: "-day" }),
    listAll<{ minutes: number; date: string; user_id: string; note: string }>(db, "timesheet", { parent: id, from: addDays(today, -90), sort: "-day" }),
    db.prepare("SELECT id FROM conversations WHERE phone = ?").bind(client.data.phone || "-").first<{ id: string }>(),
    listAll<{ period: string }>(db, "gstr2b", { parent: id }),
  ]);
  const months: Record<string, { period: string; count: number; accepted: number; review: number; twob: boolean }> = {};
  for (const d of docs) {
    const m = (months[d.data.period] ??= { period: d.data.period, count: 0, accepted: 0, review: 0, twob: false });
    m.count++;
    if (d.status === "accepted") m.accepted++;
    if (d.status === "needs_review" || d.status === "new") m.review++;
  }
  for (const t of twobs) if (months[t.data.period]) months[t.data.period]!.twob = true;
  return c.json({
    client,
    compliance,
    docs: docs.slice(0, 200),
    months: Object.values(months).sort((a, b) => b.period.localeCompare(a.period)),
    notices,
    dscs,
    tasks,
    invoices,
    time,
    minutes: time.reduce((s, t) => s + (t.data.minutes ?? 0), 0),
    outstanding: invoices.reduce((s, i) => s + dueOf(i), 0),
    conversation: conv?.id ?? null,
    portal: await portalLink(c.env, client),
    period: periodFor(today),
  });
});

/** The client's upload link (made on first use; "rotate" cancels the old one). */
ca.post("/clients/:id/portal", async (c) => {
  const u = need(c, "documents", "edit");
  const { rotate } = await body<{ rotate?: boolean }>(c.req.raw, 500);
  const client = await ensurePortal(c.env, await mustGet<Client>(c.env.DB, c.req.param("id"), "client"), u.id, rotate === true);
  const link = await portalLink(c.env, client);
  if (!link) throw new HttpError(503, "Public links are switched off on this install (LINK_SECRET isn't set).");
  return c.json({ link });
});

/** Staff upload: files for one client and month, read straight after. */
ca.post("/docs", async (c) => {
  const u = need(c, "documents", "edit");
  const form = await c.req.formData();
  const client = await mustGet<Client>(c.env.DB, String(form.get("client_id") ?? ""), "client");
  const files = form.getAll("files").filter((f): f is File => typeof f !== "string");
  const docs = await addDocuments(c.env, { client, period: String(form.get("period") ?? ""), files, source: "staff", by: u.id });
  c.executionCtx.waitUntil(
    (async () => {
      for (const d of docs) await readDocument(c.env, d.id, u.id).catch((e: unknown) => console.error("read failed", e instanceof Error ? e.message : e));
    })(),
  );
  return c.json({ added: docs.length, ids: docs.map((d) => d.id) }, 201);
});

ca.post("/docs/:id/read", async (c) => {
  const u = need(c, "documents", "edit");
  return c.json(await readDocument(c.env, c.req.param("id"), u.id));
});

/** Accept or reject one or more documents. */
ca.post("/docs/decide", async (c) => {
  const u = need(c, "documents", "edit");
  const { ids, status, note } = await body<{ ids?: string[]; status?: string; note?: string }>(c.req.raw, 40_000);
  if (!Array.isArray(ids) || !ids.length) throw bad("Choose some documents first.");
  if (status !== "accepted" && status !== "rejected" && status !== "needs_review") throw bad("Choose accept or reject.");
  for (const id of ids.slice(0, 300)) await updateRec(c.env.DB, "doc", id, { status, ...(note ? { note } : {}) }, { user: u.id });
  return c.json({ updated: Math.min(ids.length, 300) });
});

/** Rows of a sales or purchase register, read from Excel or CSV in the browser. */
ca.post("/docs/:id/rows", async (c) => {
  const u = need(c, "documents", "edit");
  const { rows, kind } = await body<{ rows?: unknown[]; kind?: string }>(c.req.raw, 2_000_000);
  if (!Array.isArray(rows) || !rows.length) throw bad("There are no rows to save.");
  if (rows.length > 5000) throw bad("That's more than 5,000 rows. Split the register by month.");
  const int = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
  const clean: RegisterRow[] = rows.map((r, i) => {
    const o = (r ?? {}) as Record<string, unknown>;
    const date = String(o.date ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw bad(`Row ${i + 1}: the date isn't valid.`);
    const row = { date, number: String(o.number ?? "").slice(0, 60), party: String(o.party ?? "").slice(0, 200), gstin: String(o.gstin ?? "").toUpperCase().slice(0, 15), taxable: int(o.taxable), cgst: int(o.cgst), sgst: int(o.sgst), igst: int(o.igst), cess: int(o.cess), total: int(o.total) };
    if (!row.total) row.total = row.taxable + row.cgst + row.sgst + row.igst + row.cess;
    return row;
  });
  const sum = clean.reduce((s, r) => ({ taxable: s.taxable + r.taxable, cgst: s.cgst + r.cgst, sgst: s.sgst + r.sgst, igst: s.igst + r.igst, total: s.total + r.total }), { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });
  const doc = await updateRec<Doc>(
    c.env.DB,
    "doc",
    c.req.param("id"),
    { kind: kind === "purchase_register" ? "purchase_register" : "sales_register", rows: clean, ...sum, read_by: "register", checks: [{ key: "read", ok: true, label: "Rows read", detail: `${clean.length} rows from the register.` }], status: "needs_review" },
    { user: u.id },
  );
  return c.json(doc);
});

ca.get("/gst/:clientId/:period", async (c) => {
  need(c, "gst");
  const period = c.req.param("period");
  if (!/^\d{4}-\d{2}$/.test(period)) throw bad("Choose a month.");
  return c.json(await monthEnd(c.env, c.req.param("clientId"), period));
});

/** GSTR-2B, as downloaded from the GST portal (the JSON file). */
ca.post("/gst/:clientId/:period/2b", async (c) => {
  const u = need(c, "gst", "edit");
  const period = c.req.param("period");
  const client = await mustGet<Client>(c.env.DB, c.req.param("clientId"), "client");
  const { json, filename } = await body<{ json?: unknown; filename?: string }>(c.req.raw, 8_000_000);
  const parsed = parse2b(json);
  if (!parsed.entries.length) throw bad("No invoices were found in that file. Download GSTR-2B as JSON from the GST portal and try again.");
  const own = ownGstins(client);
  const warnings: string[] = [];
  if (parsed.gstin && own.length && !own.includes(parsed.gstin)) warnings.push(`This GSTR-2B is for ${parsed.gstin}, which isn't one of ${client.data.name}'s GSTINs.`);
  if (parsed.period && parsed.period !== period) warnings.push(`This GSTR-2B is for ${parsed.period}, not ${period}.`);
  const existing = await gstr2bFor(c.env, client.id, period);
  const data = { client_id: client.id, period, gstin: parsed.gstin, filename: String(filename ?? "GSTR-2B.json").slice(0, 160), entries: parsed.entries };
  const rec = existing ? await updateRec(c.env.DB, "gstr2b", existing.id, data, { user: u.id }) : await createRec(c.env.DB, "gstr2b", data, { user: u.id });
  return c.json({ id: rec.id, count: parsed.entries.length, warnings });
});

/** The register as a Tally import file or a CSV for Excel. Accepted bills only. */
ca.get("/gst/:clientId/:period/export", async (c) => {
  need(c, "gst");
  const period = c.req.param("period");
  const kind = c.req.query("kind") === "sales" ? "sales" : "purchase";
  const format = c.req.query("format") === "csv" ? "csv" : "xml";
  const m = await monthEnd(c.env, c.req.param("clientId"), period);
  const vouchers = (kind === "sales" ? m.sales : m.purchase).filter((v) => v.status === "accepted");
  const ledgers = await getSetting<TallyLedgers>(c.env.DB, "tally", DEFAULT_LEDGERS);
  const company = m.client.gstins?.[0]?.trade_name || m.client.name;
  const content = format === "csv" ? registerCsv(vouchers) : tallyXml({ company, kind, vouchers, ledgers });
  return new Response(content, {
    headers: {
      "content-type": format === "csv" ? "text/csv; charset=utf-8" : "application/xml; charset=utf-8",
      "content-disposition": `attachment; filename="${slug(m.client.name)}-${period}-${kind}.${format}"`,
      "cache-control": "no-store",
    },
  });
});

/** A summary of a notice's text: what it's about, the demand, the reply date, next steps. */
ca.post("/notices/:id/summarise", async (c) => {
  const u = need(c, "notices", "edit");
  const n = await mustGet<Notice>(c.env.DB, c.req.param("id"), "notice");
  if (!n.data.text?.trim()) throw bad("Paste the notice text first.", "text");
  const r = await runTask(c.env, noticeTask, { text: n.data.text, today: todayOf(c.env) });
  const s = r.out;
  const patch: Record<string, unknown> = { summary: { ...s, by: r.provider === "model" ? r.model : "rules", at: nowIso() } };
  if (!n.data.period && s.period) patch.period = s.period.slice(0, 200);
  if ((n.data.demand === null || n.data.demand === undefined) && s.demand) patch.demand = s.demand;
  if (!n.data.due_on && s.reply_by) patch.due_on = s.reply_by;
  if ((!n.data.form || /notice$/i.test(n.data.form)) && s.form) patch.form = s.form.slice(0, 200);
  return c.json(await updateRec(c.env.DB, "notice", n.id, patch, { user: u.id }));
});

ca.get("/reports", async (c) => {
  need(c, "reports");
  const today = todayOf(c.env);
  const start = addMonths(`${today.slice(0, 7)}-01`, -5);
  const db = c.env.DB;
  const [items, time, users, billed, collected, docs] = await Promise.all([
    listAll<Comp>(db, "compliance", { from: start, to: today }),
    listAll<{ minutes: number; client_id: string; client_name: string; user_id: string }>(db, "timesheet", { from: addDays(today, -29), to: today }),
    db.prepare("SELECT id, name FROM users").all<{ id: string; name: string }>(),
    db.prepare("SELECT substr(day, 1, 7) AS m, SUM(amount) AS v FROM records WHERE entity = 'invoice' AND deleted_at IS NULL AND status NOT IN ('draft', 'cancelled') AND day >= ? GROUP BY m").bind(start).all<{ m: string; v: number }>(),
    db.prepare("SELECT substr(day, 1, 7) AS m, SUM(amount) AS v FROM records WHERE entity = 'payment' AND deleted_at IS NULL AND day >= ? GROUP BY m").bind(start).all<{ m: string; v: number }>(),
    listAll<Doc>(db, "doc", { from: undefined, to: undefined }),
  ]);
  const nameOf = (id: string) => users.results.find((u) => u.id === id)?.name ?? "Not assigned";
  const months = Array.from({ length: 6 }, (_, i) => addMonths(start, i).slice(0, 7));
  const filings = months.map((m) => {
    const mine = items.filter((x) => x.data.due.slice(0, 7) === m && x.data.status !== "na");
    const filed = mine.filter((x) => x.data.status === "filed");
    const onTime = filed.filter((x) => (x.data.filed_on || x.data.due) <= x.data.due);
    return { month: m, due: mine.length, filed: filed.length, onTime: onTime.length, late: filed.length - onTime.length, open: mine.length - filed.length };
  });
  const open = await listAll<Comp>(db, "compliance", { status: OPEN, to: addDays(today, 30) });
  const workload: Record<string, { name: string; open: number; overdue: number }> = {};
  for (const x of open) {
    const w = (workload[x.data.assignee || "-"] ??= { name: nameOf(x.data.assignee), open: 0, overdue: 0 });
    w.open++;
    if (x.data.due < today) w.overdue++;
  }
  const hoursByClient: Record<string, { name: string; minutes: number }> = {};
  const hoursByPerson: Record<string, { name: string; minutes: number }> = {};
  for (const t of time) {
    (hoursByClient[t.data.client_id] ??= { name: t.data.client_name, minutes: 0 }).minutes += t.data.minutes;
    (hoursByPerson[t.data.user_id] ??= { name: nameOf(t.data.user_id), minutes: 0 }).minutes += t.data.minutes;
  }
  const bySource: Record<string, number> = {};
  for (const d of docs.filter((x) => x.created_at >= `${addDays(today, -29)}T00:00`)) bySource[d.data.source] = (bySource[d.data.source] ?? 0) + 1;
  return c.json({
    filings,
    workload: Object.values(workload).sort((a, b) => b.open - a.open),
    fees: months.map((m) => ({ month: m, billed: billed.results.find((r) => r.m === m)?.v ?? 0, collected: collected.results.find((r) => r.m === m)?.v ?? 0 })),
    hoursByClient: Object.values(hoursByClient).sort((a, b) => b.minutes - a.minutes).slice(0, 10),
    hoursByPerson: Object.values(hoursByPerson).sort((a, b) => b.minutes - a.minutes),
    docsBySource: Object.entries(bySource).map(([source, n]) => ({ source, n })),
  });
});

// ---------- WhatsApp: what clients send ----------

export async function caInbound(env: Env, conv: Conv, m: IncomingMessage, file: FileRow | null): Promise<string> {
  const brand = await brandOf(env);
  const client = await clientByPhone(env, conv.phone);
  if (client && conv.entity_id !== client.id) await linkConversation(env.DB, conv.id, "client", client.id, client.data.name);
  const who = client?.data.name || conv.name || phoneText(conv.phone);
  const name = firstName(client?.data.contact || conv.name || client?.data.name);
  const lang = client?.data.language || "en";
  const link = client ? { entity: "client", entity_id: client.id } : {};
  const reply = (r: Reply) => respond(env, conv, "documents", { ...link, ...r }, (a) => runAction(env, conv.id, a, null));

  if (file && m.kind !== "audio") {
    if (!client) {
      await reply({ text: await say(env, "ca", "handover", lang, { name, firm: brand.name }), title: `A file from ${who}, who isn't a client`, detail: `${file.name}. Add them as a client (or link the number to one), then move the file to their documents.`, routine: false });
      return "unknown_sender";
    }
    const period = periodFor(todayOf(env));
    const doc = await createRec(env.DB, "doc", { client_id: client.id, client_name: client.data.name, period, filename: file.name, file_id: file.id, source: "whatsapp", status: "new", note: m.text.slice(0, 200) }, { user: null });
    await attachFile(env, file.id, "doc", doc.id);
    await readDocument(env, doc.id, null);
    // One thank-you per batch: a draft still waiting is updated instead.
    const since = new Date(Date.now() - 30 * 60_000).toISOString();
    const count = (await env.DB.prepare("SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ? AND direction = 'in' AND file_id IS NOT NULL AND created_at >= ?").bind(conv.id, since).first<{ n: number }>())?.n ?? 1;
    const vars = { name, firm: brand.name, count, period: formatMonthShort(period) };
    const text = await say(env, "ca", "received", lang, vars);
    const pending = await env.DB.prepare("SELECT id FROM messages WHERE conversation_id = ? AND status = 'draft' AND json_extract(meta, '$.kind') = 'received' AND created_at >= ? ORDER BY created_at DESC LIMIT 1").bind(conv.id, since).first<{ id: string }>();
    if (pending) {
      await env.DB.prepare("UPDATE messages SET body = ? WHERE id = ?").bind(text, pending.id).run();
      await env.DB.prepare("UPDATE queue SET title = ? WHERE status = 'open' AND json_extract(payload, '$.message_id') = ?").bind(`${count} files from ${who} for ${formatMonthShort(period)}`, pending.id).run();
      return "document";
    }
    const recentlyThanked = await env.DB.prepare("SELECT 1 FROM messages WHERE conversation_id = ? AND direction = 'out' AND status = 'sent' AND json_extract(meta, '$.kind') = 'received' AND created_at >= ?").bind(conv.id, since).first();
    if (recentlyThanked) return "document";
    await respondWithKind(env, conv, "documents", { ...link, text, title: `${count === 1 ? "A file" : `${count} files`} from ${who} for ${formatMonthShort(period)}`, detail: "Read and checked: see Documents.", routine: true, entity: "doc", entity_id: doc.id }, "received");
    return "document";
  }
  await reply({ text: await say(env, "ca", "handover", lang, { name, firm: brand.name }), title: `${who} wrote`, detail: m.text || (m.kind === "audio" ? "A voice note: listen in the WhatsApp inbox." : ""), routine: false });
  return "handover";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const formatMonthShort = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

/** Like respond(), and marks the draft with a kind so it can be found again. */
async function respondWithKind(env: Env, conv: Conv, workflow: string, r: Reply, kind: string): Promise<void> {
  await respond(env, conv, workflow, r, (a) => runAction(env, conv.id, a, null));
  await env.DB.prepare("UPDATE messages SET meta = json_set(COALESCE(meta, '{}'), '$.kind', ?) WHERE id = (SELECT id FROM messages WHERE conversation_id = ? AND direction = 'out' ORDER BY created_at DESC LIMIT 1)").bind(kind, conv.id).run();
}

// ---------- Scheduled: due dates, reminders and DSC expiry ----------

const vars = (v: Record<string, string | number | null | undefined>) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === null || x === undefined ? "" : String(x)]));

export async function caDocReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const period = addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  const brand = await brandOf(env);
  const clients = await listAll<Client>(env.DB, "client", { status: ["active"] });
  const items: Outgoing[] = [];
  for (const cl of clients) {
    if (!cl.data.services?.includes("gst") || !cl.data.phone) continue;
    const has = await env.DB.prepare("SELECT COUNT(*) AS n FROM records WHERE entity = 'doc' AND deleted_at IS NULL AND parent_id = ? AND json_extract(data, '$.period') = ?").bind(cl.id, period).first<{ n: number }>();
    if ((has?.n ?? 0) > 0) continue;
    const recent = await env.DB.prepare("SELECT 1 FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.phone = ? AND m.direction = 'out' AND json_extract(m.meta, '$.template.key') = 'docs_reminder' AND m.created_at >= ?").bind(cl.data.phone, new Date(Date.now() - 3 * 86_400_000).toISOString()).first();
    if (recent) continue;
    const withKey = await ensurePortal(env, cl, null);
    const lang = cl.data.language || "en";
    const v = vars({ name: firstName(cl.data.contact || cl.data.name), period: formatMonth(period), missing: "the sales and purchase bills and the bank statement", link: (await portalLink(env, withKey)) ?? "", firm: brand.name });
    items.push({ phone: cl.data.phone, name: cl.data.contact || cl.data.name, link: { entity: "client", id: cl.id }, text: await say(env, "ca", "docs_reminder", lang, v), template: { key: "docs_reminder", lang, vars: v } });
  }
  return sendBatch(env, "reminders", `${items.length} ${items.length === 1 ? "client hasn't" : "clients haven't"} sent ${formatMonth(period)}'s documents`, items);
}

export async function dscAlerts(env: Env): Promise<number> {
  const today = todayOf(env);
  const soon = await listAll<{ holder: string; client_name: string; expires_on: string; location: string }>(env.DB, "dsc", { from: today, to: addDays(today, 30), sort: "day" });
  let n = 0;
  for (const d of soon) {
    const open = await env.DB.prepare("SELECT 1 FROM queue WHERE entity = 'dsc' AND entity_id = ? AND status = 'open'").bind(d.id).first();
    if (open) continue;
    await queueItem(env.DB, { kind: "info", title: `${d.data.holder}'s DSC expires on ${formatDate(d.data.expires_on)}`, detail: `${d.data.client_name}. The token is ${d.data.location === "with_client" ? "with the client" : "with you"}. Renew it before any filing that needs a signature.`, entity: "dsc", entity_id: d.id });
    n++;
  }
  return n;
}

export async function feeReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const invoices = await listAll<Inv>(env.DB, "invoice", { status: ["issued", "part_paid"] });
  const items: Outgoing[] = [];
  for (const inv of invoices) {
    if (!inv.data.party_phone || (inv.data.due_date || inv.data.date) > addDays(today, -7)) continue;
    const v = vars({ name: firstName(inv.data.party_name), number: inv.data.number, amount: money(dueOf(inv)), link: (await invoiceLink(env, inv.id)) ?? "" });
    items.push({ phone: inv.data.party_phone, name: inv.data.party_name, link: inv.data.party_id ? { entity: "client", id: inv.data.party_id } : undefined, text: await say(env, "ca", "fee_reminder", "en", v), template: { key: "fee_reminder", lang: "en", vars: v } });
  }
  return sendBatch(env, "reminders", `${items.length} overdue fee ${items.length === 1 ? "reminder" : "reminders"}`, items);
}

export const caJobs: JobDef[] = [
  { id: "compliance", label: "Due dates for the next three months", when: "Every day at 9 am", due: (now) => now.hour === 9, run: (env) => generateCompliance(env, { months: 3 }) },
  { id: "doc_reminders", label: "Reminders for missing documents", when: "The 3rd and 8th of each month at 10 am", due: (now) => now.hour === 10 && [3, 8].includes(Number(now.date.slice(8, 10))), run: caDocReminders },
  { id: "dsc", label: "DSC expiry alerts", when: "Every day at 9 am", due: (now) => now.hour === 9, run: dscAlerts },
  { id: "fee_reminders", label: "Overdue fee reminders", when: "Mondays at 11 am", due: (now) => now.hour === 11 && now.weekday === 1, run: feeReminders },
];
