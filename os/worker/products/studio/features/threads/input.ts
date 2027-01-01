// What a message form sends: JSON, or a form upload with its files under
// "files" (at most 20, and 30 MB in all, each file up to 15 MB).
import type { Ctx } from "../../../../context.ts";
import { body, formBody } from "../../../../http.ts";
import { checkFiles, LIMITS } from "./rules.ts";
export interface MessageInput {
  fields: Record<string, unknown>;
  files: File[];
}
export async function readMessage(c: Ctx): Promise<MessageInput> {
  const type = c.req.header("content-type") ?? "";
  if (!type.toLowerCase().startsWith("multipart/form-data")) return { fields: await body<Record<string, unknown>>(c.req.raw, 20_000), files: [] };
  const form = await formBody(c.req.raw, LIMITS.bytes + 64 * 1024, "Those files are more than 30 MB together. Send them in a few messages.");
  const fields: Record<string, unknown> = {};
  const files: File[] = [];
  for (const [k, v] of form.entries()) {
    if (typeof v === "string") fields[k] = k === "internal" || k === "team_only" ? v === "true" || v === "1" || v === "on" : v;
    else if (k === "files") files.push(v);
  }
  return { fields, files: checkFiles(files) };
}
