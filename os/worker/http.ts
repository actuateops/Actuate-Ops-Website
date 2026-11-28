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
