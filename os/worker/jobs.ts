// Scheduled work, run hourly by the cron trigger. Each product lists its
// jobs (worker/products/<id>/; the clinic core adds reminders, recalls and
// review requests to clinic products): each runs at a fixed local hour and
// marks what it sent so it never sends twice. Messages follow the
// workflow's mode (worker/queue.ts sendBatch). A product without jobs runs
// only the housekeeping here.

import { isDemo, nowOf } from "./context.ts";
import type { Env } from "./env.ts";
import { serverOf } from "./products.ts";

/** The install's jobs, as Settings → Scheduled lists them. */
export const jobsOf = (env: Env) => serverOf(env).jobs.map(({ id, label, when }) => ({ id, label, when }));

export async function runJobs(env: Env, only?: string[]): Promise<Record<string, number>> {
  const now = nowOf(env);
  const due = (id: string, hourly: boolean) => (only ? only.includes(id) : hourly);
  const out: Record<string, number> = {};
  await env.DB.prepare("DELETE FROM rate_limits WHERE expires_at < ?").bind(Math.floor(Date.now() / 1000)).run();
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(new Date().toISOString()).run();
  for (const job of serverOf(env).jobs) {
    if (!due(job.id, job.due(now))) continue;
    try {
      out[job.id] = await job.run(env);
    } catch (err) {
      console.error(`job ${job.id} failed`, err instanceof Error ? err.message : err);
      out[job.id] = -1;
    }
  }
  if (isDemo(env)) console.log("jobs", JSON.stringify(out));
  return out;
}
