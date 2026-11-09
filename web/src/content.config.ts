import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

// Example projects. `kind` is required: "example" entries are illustrative,
// carry an Example badge, stay out of search results and the sitemap, and
// are replaced by "real" case studies as projects finish.
const lane = z.enum(["software", "ai", "you"]);

const examples = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: "./src/content/examples" }),
  schema: z.object({
    kind: z.enum(["example", "real"]),
    title: z.string(),
    summary: z.string(),
    sector: z.string(),
    city: z.string(),
    team: z.string(),
    workflow: z.string(),
    order: z.number().default(0),
    steps: z
      .array(z.object({ name: z.string(), owner: lane, why: z.string() }))
      .min(3)
      .refine((s) => s.some((x) => x.owner === "you"), "At least one step must stay with a person."),
    evals: z.object({
      passed: z.number().int().nonnegative(),
      total: z.number().int().positive(),
      causes: z.array(z.object({ label: z.string(), count: z.number().int().nonnegative() })),
      costPerTask: z.string(),
    }),
    impact: z.object({ revenue: z.string(), cost: z.string(), risk: z.string() }),
    headline: z.object({ value: z.string(), label: z.string() }),
  }),
});

export const collections = { examples };
