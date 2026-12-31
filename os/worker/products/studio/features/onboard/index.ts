// The new-client wizard's API and the playbooks owners edit in Settings,
// at /api/studio/onboard:
//
// - POST /                       a new client with its contacts and a project
//                                per chosen service, built from the playbook in
//                                use (onboard.ts). Owners and account managers
//                                (clients, edit). With { dryRun: true } it only
//                                checks and says what it would make.
// - GET /playbooks               the playbook in use for each service, built-in
//                                or saved, with its counts (anyone who sees clients).
// - PUT /playbooks/:service      save an edited copy, which new projects of that
//                                service then use (admins).
// - DELETE /playbooks/:service   remove the saved copy: new projects use the
//                                built-in playbook again (admins).
//
// Errors name their field; a request with several problems answers 400 with
// all of them in `errors` (the first is also in `error` and `field`).
import { Hono } from "hono";
import type { FieldError } from "../../../../../shared/schema.ts";
import { SERVICES, type Service } from "../../../../../shared/products/studio/vocab.ts";
import { createRec, deleteRec, updateRec } from "../../../../db.ts";
import { need, needAdmin, type AppEnv, type Ctx } from "../../../../context.ts";
import { body, HttpError } from "../../../../http.ts";
import type { StudioFeature } from "../../kit.ts";
import { check, create, preview } from "./onboard.ts";
import { normalise, playbooksInUse, problemsOf, savedPlaybooks } from "./saved.ts";

const invalid = (c: Ctx, errors: FieldError[]) => c.json({ error: errors[0]!.message, field: errors[0]!.field, errors }, 400);

const serviceOf = (v: string): Service => {
  const s = SERVICES.find((x) => x.value === v);
  if (!s) throw new HttpError(404, "There's no such service.");
  return s.value;
};

export const onboardApi = new Hono<AppEnv>();

onboardApi.post("/", async (c) => {
  const u = need(c, "clients", "edit");
  const b = await body(c.req.raw, 100_000);
  const checked = await check(c, b);
  if (checked.errors.length) return invalid(c, checked.errors);
  if (b.dryRun === true) return c.json(preview(checked));
  return c.json(await create(c.env, checked, u.id), 201);
});

onboardApi.get("/playbooks", async (c) => {
  need(c, "clients");
  return c.json({ playbooks: playbooksInUse(await savedPlaybooks(c.env)) });
});

onboardApi.put("/playbooks/:service", async (c) => {
  const u = needAdmin(c);
  const service = serviceOf(c.req.param("service"));
  const b = await body(c.req.raw, 400_000);
  if (b.service !== undefined && b.service !== service) return invalid(c, [{ field: "service", message: "This playbook is for another service." }]);
  const errors = problemsOf({ ...b, service });
  if (errors.length) return invalid(c, errors);
  const playbook = normalise(b, service);
  const mine = (await savedPlaybooks(c.env)).filter((r) => r.data.service === service);
  const data = playbook as unknown as Record<string, unknown>;
  if (mine[0]) await updateRec(c.env.DB, "playbook", mine[0].id, data, { user: u.id });
  else await createRec(c.env.DB, "playbook", data, { user: u.id });
  // One saved copy per service: any older ones (left by the generic records API) go.
  for (const extra of mine.slice(1)) await deleteRec(c.env.DB, "playbook", extra.id, { user: u.id });
  return c.json(playbooksInUse(await savedPlaybooks(c.env)).find((p) => p.service === service));
});

onboardApi.delete("/playbooks/:service", async (c) => {
  const u = needAdmin(c);
  const service = serviceOf(c.req.param("service"));
  const mine = (await savedPlaybooks(c.env)).filter((r) => r.data.service === service);
  for (const r of mine) await deleteRec(c.env.DB, "playbook", r.id, { user: u.id });
  return c.json({ removed: mine.length, ...playbooksInUse([]).find((p) => p.service === service)! });
});

export const onboardFeature: StudioFeature = {
  id: "onboard",
  api: onboardApi,
};
