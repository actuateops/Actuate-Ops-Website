// The client portal's security (docs/studio/plan.md, section 9). Two
// clients with contacts, and internal data marked INTERNAL-ONLY on every
// kind of record they have. A contact of one client crawls every portal GET
// route (PORTAL_GETS in portal-helpers.ts: each feature adds its own) and
// must never see the marker, a fee, a portal key or anything of the other
// client's; the other client's records are 404. Then every way a sign-in
// must stop, previews, the cookie's flags, the rate limits, and other
// products' installs.
import { describe, expect, it } from "vitest";
import { browser, makeEnv } from "../harness.ts";
import { expiringToken } from "../../worker/guards.ts";
import { todayOf } from "../../worker/context.ts";
import { addDays } from "../../shared/dates.ts";
import type { Env } from "../../worker/env.ts";
import { all, findClient, findContact, must, studioEnv, team } from "./helpers.ts";
import { addInternal, enter, getWith, idsOf, ip, leaks, linkFor, PORTAL, PORTAL_FOREIGN, PORTAL_GETS, portalAs, raw } from "./portal-helpers.ts";
const keyOf = async (env: Env, id: string) => (await env.DB.prepare("SELECT json_extract(data, '$.portal_key') AS k FROM records WHERE id = ?").bind(id).first<{ k: string }>())!.k;
/** Changes a record's data straight in the database, skipping the rules (so the session check is tested on its own, without the new key the rules would give). */
async function setRaw(env: Env, id: string, key: string, value: unknown) {
  await env.DB.prepare(`UPDATE records SET data = json_set(data, '$.${key}', json(?))${key === "status" ? ", status = ?" : ""} WHERE id = ?`)
    .bind(JSON.stringify(value), ...(key === "status" ? [value] : []), id)
    .run();
}
describe("Studio OS portal security", async () => {
  const { env } = studioEnv();
  const t = await team(env);
  const saffron = await findClient(t.owner, "Saffron Table");
  const indigo = await findClient(t.owner, "Indigo Loom");
  const mine = await addInternal(t.owner, saffron.id, "saffron");
  const theirs = await addInternal(t.owner, indigo.id, "indigo");
  const keys = await Promise.all((await all(t.owner, "contact")).map((c) => keyOf(env, c.id)));
  const foreign = [indigo.id, indigo.title, ...(await all(t.owner, "contact", indigo.id)).flatMap((c) => [c.id, c.title]), ...(await all(t.owner, "project", indigo.id)).flatMap((p) => [p.id, p.title])];
  it("never shows internal data, fees, keys or another client's records on any portal GET", async () => {
    for (const [who, client] of [["Aditi Kulkarni", "Saffron Table"], ["Kavya Rathore", "Indigo Loom"]] as const) {
      const p = await portalAs(env, t.owner, client, who);
      const ids = await idsOf(t.owner, p.clientId);
      const other = p.clientId === saffron.id ? foreign : [saffron.id, saffron.title, ...(await all(t.owner, "contact", saffron.id)).flatMap((c) => [c.id, c.title]), ...(await all(t.owner, "project", saffron.id)).flatMap((x) => [x.id, x.title])];
      const fees = [...mine.fees, ...theirs.fees];
      const paths = PORTAL_GETS.flatMap((g) => g.paths(ids));
      expect(paths.length).toBeGreaterThan(4);
      for (const path of paths) {
        for (const view of [p.b.get(`${PORTAL}${path}`), getWith(t.member, `${PORTAL}${path}`, { "x-studio-preview": p.contact.id })]) {
          const r = await view;
          expect(r.status, `${path}: ${r.text.slice(0, 200)}`).toBe(200);
          expect(leaks(r.text, { fees, foreign: [...other, ...keys] }), path).toEqual([]);
          expect(r.headers.get("cache-control")).toBe("no-store");
          expect(r.headers.get("referrer-policy")).toBe("no-referrer");
          expect(r.headers.get("x-robots-tag")).toBe("noindex");
        }
      }
    }
  });
  it("answers 404 for the other client's records, and for stored files no feature has shared", async () => {
    const p = await portalAs(env, t.owner, "Saffron Table", "Aditi Kulkarni");
    const theirIds = await idsOf(t.owner, indigo.id);
    const myIds = await idsOf(t.owner, saffron.id);
    const paths = PORTAL_FOREIGN.flatMap((g) => g.paths(theirIds));
    expect(paths.length).toBeGreaterThan(1);
    for (const path of paths) {
      const r = await p.b.get(`${PORTAL}${path}`);
      expect(r.status, path).toBe(404);
      expect(leaks(r.text, { fees: theirs.fees, foreign })).toEqual([]);
    }
    for (const id of myIds.files) expect((await p.b.get(`${PORTAL}/files/${id}`)).status).toBe(404);
    expect((await p.b.get(`${PORTAL}/projects/nope`)).status).toBe(404);
  });
  it("refuses a link or sign-in once the key is cancelled, the contact is removed or loses the portal, or the client leaves", async () => {
    const cases: [string, string, (contactId: string, clientId: string) => Promise<void>][] = [
      ["a cancelled key", "Rohan Deshpande", async (id) => void must(await t.owner.post(`/api/studio/portal/contacts/${id}/cancel`))],
      ["a removed contact", "Suresh Iyer", (id) => setRaw(env, id, "status", "removed")],
      ["the portal turned off", "Lakshmi Narayan", (id) => setRaw(env, id, "portal", false)],
      ["a client who left", "Pooja Reddy", (_id, client) => setRaw(env, client, "status", "left")],
    ];
    for (const [what, name, change] of cases) {
      const contact = await findContact(t.owner, name);
      const link = await linkFor(t.owner, contact.id);
      const { b, res } = await enter(env, link.token);
      expect(res.status, what).toBe(200);
      await change(contact.id, contact.data.client_id);
      const me = await b.get<{ code: string }>(`${PORTAL}/me`);
      expect(me.status, what).toBe(401);
      expect(me.json.code, what).toBe("signed_out");
      expect(me.headers.get("set-cookie"), what).toMatch(/^os_portal=;/);
      const again = await enter(env, link.token);
      expect(again.res.status, what).toBe(401);
      // The team can't make a working link for them either (except after cancelling, which is meant to be undone by a new link).
      if (what !== "a cancelled key") expect((await t.owner.post(`/api/studio/portal/contacts/${contact.id}/link`)).status, what).toBe(409);
    }
    // Every contact's real changes go through the rules too: removing someone gives them a new key.
    const before = await keyOf(env, (await findContact(t.owner, "Kavya Rathore")).id);
    must(await t.owner.patch(`/api/r/contact/${(await findContact(t.owner, "Kavya Rathore")).id}`, { status: "removed" }));
    expect(await keyOf(env, (await findContact(t.owner, "Kavya Rathore")).id)).not.toBe(before);
  });
  it("refuses expired and tampered links and cookies, and tokens made for the other purpose", async () => {
    const aditi = await findContact(t.owner, "Aditi Kulkarni", saffron.id);
    const key = await keyOf(env, aditi.id);
    const long = addDays(todayOf(env), -15);
    const expired = await expiringToken(env, "studio-link", aditi.id, 14, key, long);
    const r = await enter(env, expired.token);
    expect(r.res.status).toBe(401);
    expect(r.res.json).toMatchObject({ code: "signed_out", reason: "expired" });
    const good = await linkFor(t.owner, aditi.id);
    const flipped = good.token.slice(0, -1) + (good.token.endsWith("0") ? "1" : "0");
    for (const token of [flipped, good.token.replace("con_demo_saffron_1", "con_demo_saffron_2"), "nonsense", `${good.token}x`, ""]) {
      const x = await enter(env, token);
      expect([400, 401], token).toContain(x.res.status);
      expect(x.res.headers.get("set-cookie"), token).toBeNull();
    }
    // A sign-in cookie can't be used as a link, nor a link as a cookie.
    const session = await expiringToken(env, "studio-session", aditi.id, 30, key);
    expect((await enter(env, session.token)).res.status).toBe(401);
    const b = browser(env);
    for (const cookie of [good.token, (await expiringToken(env, "studio-session", aditi.id, 30, key, addDays(todayOf(env), -31))).token, flipped]) {
      const me = await getWith(b, `${PORTAL}/me`, { cookie: `os_portal=${cookie}` });
      expect(me.status).toBe(401);
      expect((me.json as { code: string }).code).toBe("signed_out");
    }
    expect((await getWith(b, `${PORTAL}/me`, { cookie: `os_portal=${session.token}` })).status).toBe(200);
  });
  it("keeps previews read-only, and refuses the preview header without a team session or a role that can see clients", async () => {
    const aditi = await findContact(t.owner, "Aditi Kulkarni", saffron.id);
    const pv = { "x-studio-preview": aditi.id };
    for (const [method, path, json] of [["POST", "/leave", {}], ["POST", "/enter", { token: (await linkFor(t.owner, aditi.id)).token }], ["POST", "/link", { email: "aditi@saffrontable.example" }]] as const) {
      const r = await t.manager.call<{ code: string }>(method, `${PORTAL}${path}`, json, { ...pv, "cf-connecting-ip": ip() });
      expect(r.status, path).toBe(403);
      expect(r.json.code, path).toBe("preview");
      expect(r.headers.get("set-cookie"), path).toBeNull();
    }
    // A contact's own cookie with the header isn't a team session.
    const p = await portalAs(env, t.owner, "Saffron Table", "Aditi Kulkarni");
    const stranger = await getWith(p.b, `${PORTAL}/home`, pv);
    expect(stranger.status).toBe(401);
    expect((stranger.json as { code: string }).code).toBe("preview_signed_out");
    expect((await getWith(browser(env), `${PORTAL}/me`, pv)).status).toBe(401);
    // Every Studio role can see clients, so the role check can't be met here; a contact that doesn't exist is a 404.
    expect((await getWith(t.owner, `${PORTAL}/me`, { "x-studio-preview": "con_nobody" })).status).toBe(404);
  });
  it("sets the cookie HttpOnly, SameSite=Lax, for the portal's API only, 30 days, Secure on https", async () => {
    const aditi = await findContact(t.owner, "Aditi Kulkarni", saffron.id);
    const { res } = await enter(env, (await linkFor(t.owner, aditi.id)).token);
    const set = res.headers.get("set-cookie")!;
    expect(set).toMatch(/HttpOnly/);
    expect(set).toMatch(/SameSite=Lax/);
    expect(set).toMatch(/Path=\/api\/public\/studio(;|$)/);
    expect(set).toMatch(/Max-Age=2592000/);
    expect(set).not.toMatch(/Secure/);
    const secure = await raw(env, `https://portal.example/api/public/studio/portal/enter`, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip() }, body: JSON.stringify({ token: (await linkFor(t.owner, aditi.id)).token }) });
    expect(secure.status).toBe(200);
    expect(secure.headers.get("set-cookie")).toMatch(/Secure/);
    // A write from another site is refused before anything else.
    const cross = await raw(env, `http://localhost/api/public/studio/portal/enter`, { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, body: JSON.stringify({ token: "x" }) });
    expect(cross.status).toBe(403);
  });
  it("limits link requests per address and per email, and sign-ins per address", async () => {
    const { env: e } = studioEnv();
    const a = browser(e);
    const ask = (email: string, from: string) => a.call("POST", `${PORTAL}/link`, { email }, { "cf-connecting-ip": from });
    for (let i = 0; i < 5; i++) expect((await ask(`person${i}@nowhere.example`, "203.0.113.7")).status).toBe(200);
    expect((await ask("person9@nowhere.example", "203.0.113.7")).status).toBe(429);
    for (let i = 0; i < 3; i++) expect((await ask("aditi@saffrontable.example", ip())).status).toBe(200);
    expect((await ask("aditi@saffrontable.example", ip())).status).toBe(429);
    for (let i = 0; i < 30; i++) expect((await enter(e, "con_x_x1.000000000000000000000000", "203.0.113.8")).res.status).toBe(401);
    expect((await enter(e, "con_x_x1.000000000000000000000000", "203.0.113.8")).res.status).toBe(429);
  });
  it("only gives three links a day to one person, however often they ask", async () => {
    const { env: e } = studioEnv();
    const a = browser(e);
    const got: (string | undefined)[] = [];
    for (let i = 0; i < 3; i++) got.push((await a.call<{ link?: string }>("POST", `${PORTAL}/link`, { email: "aditi@saffrontable.example" }, { "cf-connecting-ip": ip() })).json.link);
    // The per-email hourly limit is three as well, so the fourth asks an hour later.
    const later = (await a.call<{ link?: string }>("POST", `${PORTAL}/link`, { email: "aditi@saffrontable.example" }, { "cf-connecting-ip": ip() })).status;
    expect(got.every((l) => typeof l === "string")).toBe(true);
    expect(later).toBe(429);
  });
  it("answers 404 on other products' installs", async () => {
    for (const id of ["ca", "jewellery", "dental"]) {
      const { env: e } = makeEnv(id);
      const b = browser(e);
      for (const [method, path] of [["GET", "/me"], ["GET", "/home"], ["GET", "/projects"], ["POST", "/enter"], ["POST", "/link"], ["GET", "/files/x"]] as const) {
        const r = await b.call(method, `${PORTAL}${path}`, method === "POST" ? {} : undefined, { "cf-connecting-ip": ip() });
        expect(r.status, `${id} ${path}`).toBe(404);
      }
      expect((await b.get("/api/studio/portal/contacts/x")).status).toBe(404);
    }
  });
});
