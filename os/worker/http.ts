// Errors that are safe to show people, and JSON bodies with a size limit.

export class HttpError extends Error {
  readonly status: number;
  readonly field: string | undefined;
  constructor(status: number, message: string, field?: string) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

export const bad = (message: string, field?: string) => new HttpError(400, message, field);

/** A setting's text: control characters out, trimmed, and refused when it's needed but empty or too long. */
export const settingText = (v: unknown, max: number, label: string, required = false): string => {
  const s = typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim() : "";
  if (required && !s) throw bad(`${label} is needed.`);
  if (s.length > max) throw bad(`${label} is too long (${max} characters at most).`);
  return s;
};
export const notFound = (what = "That") => new HttpError(404, `${what} doesn't exist, or it was deleted.`);
export const forbidden = (message = "Your role can't do that.") => new HttpError(403, message);

export async function body<T = Record<string, unknown>>(req: Request, max = 200_000): Promise<T> {
  const type = (req.headers.get("content-type") ?? "").toLowerCase();
  if (!type.startsWith("application/json")) throw new HttpError(415, "Send JSON.");
  const text = await req.text();
  if (new TextEncoder().encode(text).length > max) throw new HttpError(413, "That's more than can be sent in one go.");
  try {
    const v = JSON.parse(text) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error();
    return v as T;
  } catch {
    throw bad("The request wasn't valid JSON.");
  }
}

/** A multipart form, read with a size limit (so an upload can't be bigger than it says). */
export async function formBody(req: Request, max: number, tooBig = "That's more than can be sent in one go."): Promise<FormData> {
  const type = req.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("multipart/form-data")) throw new HttpError(415, "Send it as a form upload.");
  if (Number(req.headers.get("content-length") ?? 0) > max) throw new HttpError(413, tooBig);
  const reader = req.body?.getReader();
  if (!reader) throw bad("Nothing was sent.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new HttpError(413, tooBig);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.byteLength;
  }
  try {
    return await new Response(bytes, { headers: { "content-type": type } }).formData();
  } catch {
    throw bad("The upload wasn't a valid form.");
  }
}

export const uid = (prefix = "") => `${prefix}${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
export const nowIso = () => new Date().toISOString();

export async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hmac(key: string, data: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compares two strings in constant time. */
export function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
