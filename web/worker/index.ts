// suvriti-web Worker.
//
// Every page is a static file in dist/ and is served by Workers static assets
// without running this code. wrangler.jsonc sends only /api/* here first
// (`run_worker_first`). Anything else that reaches the Worker is handed back
// to the static assets.
//
// The API endpoints (X-ray, founding-sprint applications) arrive in later
// tasks; for now every /api/* path answers with a JSON 404.

export interface Env {
  ASSETS: Fetcher;
}

/** An error with an HTTP status and a message that is safe to show visitors. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// _headers only covers static files, so API responses carry their own.
const API_HEADERS: Record<string, string> = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: API_HEADERS });
}

async function handleApi(_req: Request, _env: Env, url: URL): Promise<Response> {
  throw new HttpError(404, `There's nothing at ${url.pathname}.`);
}

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(req, env, url);
      } catch (err) {
        if (err instanceof HttpError) return json({ error: err.message }, err.status);
        console.error(err);
        return json({ error: "Something went wrong on our side. Please try again." }, 500);
      }
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
