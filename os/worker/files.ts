// Files (X-rays, bills, contracts, logos) in the install's own R2 bucket.
// Names in the bucket are random and never shown; files are only served
// through the API, after an access check or a signed link.

import type { Env } from "./env.ts";
import { HttpError, nowIso, uid } from "./http.ts";

export const MAX_FILE = 15 * 1024 * 1024;
const ALLOWED = /^(image\/(png|jpe?g|webp|gif|heic|heif)|application\/pdf|text\/(csv|plain)|application\/(json|xml|zip|vnd\.ms-excel|vnd\.openxmlformats-officedocument\.(spreadsheetml\.sheet|wordprocessingml\.document))|audio\/(ogg|mpeg|mp4|aac|amr|webm)|text\/xml)$/;

export interface FileRow {
  id: string;
  r2_key: string;
  name: string;
  type: string;
  size: number;
  entity: string | null;
  entity_id: string | null;
  created_at: string;
}

const bucket = (env: Env) => {
  if (!env.FILES) throw new HttpError(503, "File storage isn't set up for this install.");
  return env.FILES;
};

export async function saveFile(env: Env, f: { name: string; type: string; bytes: ArrayBuffer | Uint8Array; entity?: string | null; entity_id?: string | null; by?: string | null }): Promise<FileRow> {
  const type = (f.type || "application/octet-stream").toLowerCase();
  if (!ALLOWED.test(type)) throw new HttpError(415, "That kind of file can't be uploaded. Use a photo, PDF, Excel or CSV file.");
  const size = f.bytes instanceof Uint8Array ? f.bytes.byteLength : f.bytes.byteLength;
  if (size > MAX_FILE) throw new HttpError(413, "That file is larger than 15 MB.");
  const id = uid("f_");
  const key = `${f.entity ?? "misc"}/${id}`;
  await bucket(env).put(key, f.bytes, { httpMetadata: { contentType: type } });
  const name = f.name.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 160) || "file";
  await env.DB.prepare("INSERT INTO files (id, r2_key, name, type, size, entity, entity_id, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, key, name, type, size, f.entity ?? null, f.entity_id ?? null, nowIso(), f.by ?? null)
    .run();
  return { id, r2_key: key, name, type, size, entity: f.entity ?? null, entity_id: f.entity_id ?? null, created_at: nowIso() };
}

export async function fileRow(env: Env, id: string): Promise<FileRow | null> {
  return env.DB.prepare("SELECT id, r2_key, name, type, size, entity, entity_id, created_at FROM files WHERE id = ?").bind(id).first<FileRow>();
}

export async function fileResponse(env: Env, id: string, download = false): Promise<Response> {
  const row = await fileRow(env, id);
  if (!row) throw new HttpError(404, "That file doesn't exist.");
  const obj = await bucket(env).get(row.r2_key);
  if (!obj) throw new HttpError(404, "That file is missing from storage.");
  return new Response(obj.body, {
    headers: {
      "content-type": row.type,
      "content-disposition": `${download ? "attachment" : "inline"}; filename="${row.name.replace(/"/g, "")}"`,
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
    },
  });
}

export async function fileBytes(env: Env, id: string): Promise<{ row: FileRow; bytes: ArrayBuffer } | null> {
  const row = await fileRow(env, id);
  if (!row) return null;
  const obj = await bucket(env).get(row.r2_key);
  return obj ? { row, bytes: await obj.arrayBuffer() } : null;
}

export async function attachFile(env: Env, id: string, entity: string, entityId: string): Promise<void> {
  await env.DB.prepare("UPDATE files SET entity = ?, entity_id = ? WHERE id = ?").bind(entity, entityId, id).run();
}

export const toBase64 = (bytes: ArrayBuffer) => {
  let s = "";
  const u = new Uint8Array(bytes);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
