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
import {
  handleClubLogin,
  handleClubLogout,
  handleClubMe,
  handleCreateRun,
  handleDeleteRun,
  handleGetRun,
  handleListRuns,
  handleUpdateRun,
} from "./club";
import { handleScan } from "./scan";
import { handleGetRun as handlePublicRun, handleListClubs, handleListRuns as handlePublicRuns } from "./public";
import { handleProgress } from "./progress";
import { handleQrView } from "./qrView";
import { handleApiScan, handleClubDetail, handlePassport } from "./passport";

export interface Env extends AuthEnv {
  ASSETS: Fetcher;
}

const runPathMatch = (pathname: string) => pathname.match(/^\/api\/club\/runs\/([A-Za-z0-9-]+)$/);
const scanPathMatch = (pathname: string) => pathname.match(/^\/scan\/([A-Za-z0-9_-]+)$/);
const publicRunPathMatch = (pathname: string) => pathname.match(/^\/api\/runs\/([A-Za-z0-9-]+)$/);
const clubDetailPathMatch = (pathname: string) => pathname.match(/^\/api\/clubs\/([A-Za-z0-9-]+)$/);
const qrViewPathMatch = (pathname: string) => pathname.match(/^\/club\/runs\/([A-Za-z0-9-]+)\/qr$/);

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;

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
    // Runner progress checklist (ticket #7): private, session-scoped.
    if (url.pathname === "/api/me/progress" && request.method === "GET") {
      return handleProgress(request, env);
    }

    // Public discovery API (ticket #6): no login required, read-only.
    if (pathname === "/api/clubs" && method === "GET") return handleListClubs(request, env);
    if (pathname === "/api/runs" && method === "GET") return handlePublicRuns(request, env);
    const publicRunMatch = publicRunPathMatch(pathname);
    if (publicRunMatch && method === "GET") return handlePublicRun(request, env, publicRunMatch[1]);

    // Runner-facing Passport API (spec issue #18): session-scoped scan flow
    // and passport state; club detail is public but adds the caller's stamp.
    if (pathname === "/api/scan" && method === "POST") return handleApiScan(request, env);
    if (pathname === "/api/passport" && method === "GET") return handlePassport(request, env);
    const clubDetailMatch = clubDetailPathMatch(pathname);
    if (clubDetailMatch && method === "GET") return handleClubDetail(request, env, clubDetailMatch[1]);

    if (url.pathname === "/api/health") {
      const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM editions").first<{ n: number }>();
      return Response.json({ status: "ok", editions: row?.n ?? 0 });
    }

    // Run Club account + run management API (ticket #4).
    if (pathname === "/api/club/login" && method === "POST") return handleClubLogin(request, env);
    if (pathname === "/api/club/logout" && method === "POST") return handleClubLogout(request, env);
    if (pathname === "/api/club/me" && method === "GET") return handleClubMe(request, env);
    if (pathname === "/api/club/runs" && method === "GET") return handleListRuns(request, env);
    if (pathname === "/api/club/runs" && method === "POST") return handleCreateRun(request, env);
    const runMatch = runPathMatch(pathname);
    if (runMatch) {
      const runId = runMatch[1];
      if (method === "GET") return handleGetRun(request, env, runId);
      if (method === "PUT") return handleUpdateRun(request, env, runId);
      if (method === "DELETE") return handleDeleteRun(request, env, runId);
    }

    // Scan-to-stamp (ticket #5): the URL encoded in a run's QR code.
    const scanMatch = scanPathMatch(pathname);
    if (scanMatch && method === "GET") return handleScan(request, env, scanMatch[1]);

    // Club QR display view (ticket #8): full-screen QR page per run.
    const qrMatch = qrViewPathMatch(pathname);
    if (qrMatch && method === "GET") return handleQrView(request, env, qrMatch[1]);

    // Everything else (including / and /logos/*.svg) is the built React SPA
    // from apps/web.
    return env.ASSETS.fetch(request);
  },
};
