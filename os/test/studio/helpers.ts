// Shared helpers for Studio OS's tests: a demo install, the team signed in
// by role (one browser each, as the harness keeps one cookie per browser),
// and finders by name for the demo's clients, contacts, projects, stages
// and items. test/studio/records.test.ts shows them in use.
import { browser, makeEnv, type Res } from "../harness.ts";
import type { Env } from "../../worker/env.ts";
import type { Rec } from "../../shared/schema.ts";
import type { Client, Contact, Item, Project, Stage } from "../../worker/products/studio/core.ts";
export type Browser = ReturnType<typeof browser>;
export type Role = "owner" | "manager" | "member";
export interface List<T> {
  items: Rec<T>[];
  total: number;
}
/** A new Studio OS demo install. Its first request seeds the demo (DEMO=1). */
export const studioEnv = (extra: Partial<Env> = {}) => makeEnv("studio", extra);
/** A browser signed in as the demo's person in this role. */
export async function signedIn(env: Env, role: Role): Promise<Browser> {
  const b = browser(env);
  await b.as(role);
  return b;
}
/** The demo team, each in their own browser: Neelesh Jain (owner), Riya Sharma (manager) and Kabir Rao (member). */
export async function team(env: Env): Promise<Record<Role, Browser>> {
  const owner = await signedIn(env, "owner");
  const [manager, member] = await Promise.all([signedIn(env, "manager"), signedIn(env, "member")]);
  return { owner, manager, member };
}
/** The answer's JSON, or an error with the status and text. */
export function must<T>(r: Res<T>, status = 200): T {
  if (r.status !== status) throw new Error(`Expected ${status}, got ${r.status}: ${r.text.slice(0, 300)}`);
  return r.json;
}
/** Every record of a kind (under one parent if given), as this browser may see them. */
export async function all<T = Record<string, unknown>>(b: Browser, entity: string, parent?: string): Promise<Rec<T>[]> {
  const q = new URLSearchParams({ limit: "2000" });
  if (parent) q.set("parent", parent);
  return must(await b.get<List<T>>(`/api/r/${entity}?${q}`)).items;
}
async function find<T>(b: Browser, entity: string, title: string, parent?: string): Promise<Rec<T>> {
  const hit = (await all<T>(b, entity, parent)).find((r) => r.title.toLowerCase() === title.toLowerCase());
  if (!hit) throw new Error(`There's no ${entity} called "${title}"${parent ? ` under ${parent}` : ""}.`);
  return hit;
}
/** A client by name ("Saffron Table"). */
export const findClient = (b: Browser, name: string) => find<Client>(b, "client", name);
/** A contact by name, optionally of one client. */
export const findContact = (b: Browser, name: string, clientId?: string) => find<Contact>(b, "contact", name, clientId);
/** A project by name, optionally of one client. */
export const findProject = (b: Browser, name: string, clientId?: string) => find<Project>(b, "project", name, clientId);
/** A stage by name on a project. */
export const findStage = (b: Browser, name: string, projectId: string) => find<Stage>(b, "stage", name, projectId);
/** An item by title, optionally on one project. */
export const findItem = (b: Browser, title: string, projectId?: string) => find<Item>(b, "item", title, projectId);
