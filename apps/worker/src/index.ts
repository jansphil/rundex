// rundex worker: serves the API and the built static assets of apps/web.
// D1 (binding DB) is the only database.
//
// The worker is built by createWorker(deps): the ID-token verifier is the
// injected seam (spec #67, ADR-0004) — production wires the real JWKS
// verifier from firebaseVerify.ts below, tests pass a stub via createWorker
// (see test/session.test.ts; the HTTP test suite rewrite is ticket #72).

import {
  handleDisplayName,
  handleLogout,
  handleMe,
  handleSession,
  type AuthEnv,
  type IdTokenVerifier,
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
import { handleApiScan, handleClubDetail, handlePassport } from "./passport";
import { createFirebaseVerifier } from "./firebaseVerify";

export interface Env extends AuthEnv {
  ASSETS: Fetcher;
}

export interface WorkerDeps {
  /**
   * The ID-token verifier seam. Either a ready IdTokenVerifier (tests stub
   * it) or a factory receiving the request env — production needs env because
   * FIREBASE_PROJECT_ID is configuration. The JWKS key cache lives at module
   * level in firebaseVerify.ts, so calling the factory per request is cheap.
   */
  verifier: IdTokenVerifier | ((env: Env) => IdTokenVerifier);
}

const runPathMatch = (pathname: string) => pathname.match(/^\/api\/club\/runs\/([A-Za-z0-9-]+)$/);
const scanPathMatch = (pathname: string) => pathname.match(/^\/scan\/([A-Za-z0-9_-]+)$/);
const publicRunPathMatch = (pathname: string) => pathname.match(/^\/api\/runs\/([A-Za-z0-9-]+)$/);
const clubDetailPathMatch = (pathname: string) => pathname.match(/^\/api\/clubs\/([A-Za-z0-9-]+)$/);

export function createWorker(deps: WorkerDeps) {
  return {
    async fetch(request: Request, env: Env): Promise<Response> {
      const url = new URL(request.url);
      const { pathname } = url;
      const method = request.method;

      // Runner auth (spec #67): Firebase ID-token exchange for the HttpOnly
      // session cookie; the cookie session itself is unchanged.
      if (pathname === "/api/auth/session" && method === "POST") {
        const verifier = typeof deps.verifier === "function" ? deps.verifier(env) : deps.verifier;
        return handleSession(request, env, verifier);
      }
      if (pathname === "/api/auth/logout" && method === "POST") {
        return handleLogout(request, env);
      }
      if (pathname === "/api/me" && method === "GET") {
        return handleMe(request, env);
      }
      if (pathname === "/api/me/display-name" && method === "POST") {
        return handleDisplayName(request, env);
      }
      // Runner progress checklist (ticket #7): private, session-scoped.
      if (pathname === "/api/me/progress" && method === "GET") {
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

      if (pathname === "/api/health") {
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

      // Serve the SPA shell for direct visits to the separate club workspace.
      if (/^\/club-workspace\/?$/.test(pathname) && (method === "GET" || method === "HEAD")) {
        url.pathname = "/";
        return env.ASSETS.fetch(new Request(url, request));
      }

      // Everything else (including / and /logos/*.svg) is the built React SPA
      // from apps/web.
      return env.ASSETS.fetch(request);
    },
  };
}

// Production wiring: the real JWKS verifier (firebaseVerify.ts), constructed
// per request from env configuration.
export default createWorker({
  verifier: (env) => createFirebaseVerifier(env.FIREBASE_PROJECT_ID),
});
