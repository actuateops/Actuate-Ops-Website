// OB/GYN OS on the server. It has the "clinic" capability, so the clinic
// core's API (/api/clinic/), settings, reminders and recalls, booking page
// and hooks come with it (worker/clinic.ts, worker/clinic-site.ts). Its own
// parts go here: its API at /api/obgyn/, its WhatsApp pipeline, website
// parts, jobs and seed. Until it has a pipeline, every WhatsApp message is
// handed to a person.

import { Hono } from "hono";
import { listAll } from "../../db.ts";
import { need, todayOf, type AppEnv } from "../../context.ts";
import type { ServerProduct } from "../../products.ts";
import { basicToday } from "../../today.ts";
import type { Appt } from "../../clinic.ts";
import { seedObgyn } from "./seed.ts";

const obgyn = new Hono<AppEnv>();

/** Today, for now: what's waiting, today's money and the day's appointments. */
obgyn.get("/today", async (c) => {
  need(c, "dashboard");
  const today = todayOf(c.env);
  const [basics, appts] = await Promise.all([basicToday(c.env), listAll<Appt>(c.env.DB, "appointment", { from: today, to: today, notStatus: ["cancelled"], sort: "start" })]);
  return c.json({ ...basics, appointments: appts.length });
});

export const obgynServer: ServerProduct = {
  id: "obgyn",
  router: obgyn,
  seed: seedObgyn,
  search: ["patient", "appointment", "invoice"],
};
