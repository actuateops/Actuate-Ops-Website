// The product registry: every registered product boots into a working demo,
// and an unknown or unfinished product only ever gets the safe defaults,
// never another product's behaviour.

import { describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import { PACKS } from "../shared/products/index.ts";
import { packOf, productOf } from "../shared/products.ts";
import type { Boot } from "../shared/api.ts";

const ids = PACKS.map((p) => p.def.id);

describe("Registered products", () => {
  it("are the six products, each with an admin role and a demo brand", () => {
    expect(ids).toEqual(["dental", "ca", "events", "obgyn", "dance", "jewellery", "studio"]);
    for (const p of PACKS) {
      expect(p.def.roles.some((r) => r.admin), p.def.id).toBe(true);
      expect(p.def.demo.name.length, p.def.id).toBeGreaterThan(2);
      expect(p.def.demo.colour, p.def.id).toMatch(/^#[0-9a-f]{6}$/);
      expect(p.entities, p.def.id).toContain("invoice");
    }
  });

  for (const id of ids) {
    describe(id, () => {
      const { env } = makeEnv(id);
      const b = browser(env);

      it("boots a branded demo with a sign-in for every role", async () => {
        const r = await b.get<Boot>("/api/boot");
        expect(r.status, r.text).toBe(200);
        expect(r.json.product).toBe(id);
        expect(r.json.brand.name).toBe(productOf(id).demo.name);
        expect(r.json.demoReady).toBe(true);
        const roles = productOf(id).roles.map((x) => x.id);
        expect(r.json.demoUsers?.map((u) => u.role).sort()).toEqual([...roles].sort());
        for (const role of roles) {
          await b.as(role);
          const me = await b.get<Boot>("/api/boot");
          expect(me.json.me?.role, `${id} as ${role}`).toBe(role);
        }
      });

      it("answers its Today and the shared pages for the admin", async () => {
        await b.as(productOf(id).roles.find((x) => x.admin)!.id);
        for (const path of [`/api/${id}/today`, "/api/counts", "/api/queue", "/api/conversations", "/api/billing/summary", "/api/admin/settings"]) {
          const r = await b.get(path);
          expect(r.status, `${id} ${path}: ${r.text.slice(0, 200)}`).toBe(200);
        }
      });

      it("refuses another product's API", async () => {
        for (const other of ids.filter((x) => x !== id)) {
          const r = await b.get(`/api/${other}/today`);
          expect(r.status, `${id} calling /api/${other}/today`).toBe(404);
        }
      });
    });
  }
});

describe("An unknown product", () => {
  const { env } = makeEnv("nope");
  const b = browser(env);

  it("gets safe defaults instead of another product's", () => {
    const pack = packOf("nope");
    expect(pack.def.id).toBe("nope");
    expect(pack.def.roles.map((r) => r.id)).toEqual(["owner"]);
    expect(packOf("").def.roles.length).toBe(1);
  });

  it("boots, and hands every WhatsApp message to a person", async () => {
    const boot = await b.get<Boot>("/api/boot");
    expect(boot.status, boot.text).toBe(200);
    expect(boot.json.product).toBe("nope");
    await b.as("owner");
    const sim = await b.post<{ outcome: string }>("/api/simulate", { phone: "9876500001", name: "Test", text: "Can I book a cleaning on Monday evening?" });
    expect(sim.status, sim.text).toBe(200);
    expect(sim.json.outcome).toBe("handover");
  });

  it("has none of the products' or the clinic core's APIs", async () => {
    for (const path of ["/api/dental/today", "/api/ca/today", "/api/events/today", "/api/clinic/calendar"]) {
      expect((await b.get(path)).status, path).toBe(404);
    }
  });
});

describe("Field-level access on generic records", () => {
  const { env } = makeEnv("dance");
  const b = browser(env);
  type List = { items: { id: string; data: Record<string, unknown> }[] };

  it("hides an instructor's pay from roles without Instructor pay, and ignores it in their writes", async () => {
    await b.get("/api/boot");
    await b.as("owner");
    const all = await b.get<List>("/api/r/instructor?limit=50");
    expect(all.status, all.text).toBe(200);
    const paid = all.json.items.find((r) => typeof r.data.per_class === "number");
    expect(paid, "an instructor with a per-class rate").toBeTruthy();

    await b.as("frontdesk");
    const desk = await b.get<List>("/api/r/instructor?limit=50");
    expect(desk.status, desk.text).toBe(200);
    for (const r of desk.json.items) for (const k of ["pay_basis", "per_class", "share_pct"]) expect(r.data, `${r.id}.${k}`).not.toHaveProperty(k);
    const one = await b.get<{ data: Record<string, unknown> }>(`/api/r/instructor/${paid!.id}`);
    expect(one.json.data).not.toHaveProperty("per_class");
    const csv = await b.get(`/api/export/instructor`);
    if (csv.status === 200) expect(csv.text).not.toMatch(/Pay per class/);
    const write = await b.patch<{ data: Record<string, unknown> }>(`/api/r/instructor/${paid!.id}`, { per_class: 100 });
    expect([200, 403]).toContain(write.status);
    if (write.status === 200) expect(write.json.data).not.toHaveProperty("per_class");

    await b.as("owner");
    const after = await b.get<{ data: Record<string, unknown> }>(`/api/r/instructor/${paid!.id}`);
    expect(after.json.data.per_class).toBe(paid!.data.per_class);
  });
});
