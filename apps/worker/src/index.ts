// rundex worker: serves the API and the built static assets of apps/web.
// D1 (binding DB) is the only database.

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ENVIRONMENT: string;
}

const placeholderHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>rundex — gotta run &#x27;em all</title>
  </head>
  <body>
    <h1>rundex</h1>
    <p>gotta run &#x27;em all</p>
    <p>Düsseldorf running challenge — placeholder page, more coming soon.</p>
  </body>
</html>
`;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM editions").first<{ n: number }>();
      return Response.json({ status: "ok", editions: row?.n ?? 0 });
    }

    if (url.pathname === "/") {
      return new Response(placeholderHtml, {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }

    return env.ASSETS.fetch(request);
  },
};
