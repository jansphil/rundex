// rundex worker: serves the API and the built static assets of apps/web.
// D1 (binding DB) is the only database.

import {
  handleDisplayName,
  handleLogout,
  handleMagicLinkRequest,
  handleMe,
  handleVerify,
  type AuthEnv,
} from "./auth";

export interface Env extends AuthEnv {
  ASSETS: Fetcher;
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

    // Runner auth (ticket #3): email magic link + HttpOnly session cookie.
    if (url.pathname === "/api/auth/magic-link" && request.method === "POST") {
      return handleMagicLinkRequest(request, env);
    }
    if (url.pathname === "/api/auth/verify" && request.method === "GET") {
      return handleVerify(request, env);
    }
    if (url.pathname === "/api/auth/logout" && request.method === "POST") {
      return handleLogout(request, env);
    }
    if (url.pathname === "/api/me" && request.method === "GET") {
      return handleMe(request, env);
    }
    if (url.pathname === "/api/me/display-name" && request.method === "POST") {
      return handleDisplayName(request, env);
    }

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
