import { expect } from "vitest";
import { env } from "cloudflare:test";
import type { RunnerAuthClaims } from "@rundex/domain";
import { createWorker, type Env } from "../src/index";
import type { IdTokenVerifier } from "../src/auth";

// Shared test helpers for the HTTP-level suites (ticket #72, spec #67).
//
// Wire-up choice (documented per the ticket): every suite builds its own
// worker via createWorker({ verifier }) from src/index.ts — the DI seam from
// ticket #71 — with a stub IdTokenVerifier, instead of using the cloudflare:test
// SELF binding (which goes through the production default export wiring the
// real JWKS verifier). The stub maps token strings to claims; production
// wiring stays real in src/index.ts. See test/auth.test.ts for the
// session-exchange behavior tests.

export const BASE = "http://localhost";

/** The Env passed to worker.fetch in tests: local D1 + fixture assets. */
export function testEnv(): Env {
  return {
    DB: env.DB,
    ASSETS: env.ASSETS,
    ENVIRONMENT: "development",
    FIREBASE_PROJECT_ID: "test-project",
  };
}

/** Extracts the rundex_session cookie value from a response, or null. */
export function sessionCookieOf(res: Response): string | null {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return null;
  const match = setCookie.match(/rundex_session=([^;]+)/);
  return match ? match[1] : null;
}

export type TestWorker = ReturnType<typeof createWorker>;

export interface TestContext {
  worker: TestWorker;
  env: Env;
  /** fetch(path, init) — path is appended to BASE unless it is a full URL. */
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
}

/**
 * Creates a test worker with a stub ID-token verifier.
 *
 * The stub maps token strings to claims. By default a token of the form
 * `token-<email>` yields verified claims `{ uid: "uid-<email>", email,
 * emailVerified: true }` — enough for suites that just need a logged-in
 * runner. Pass `claimsByToken` to override specific tokens (e.g. unverified
 * email, a different uid, or null to simulate an invalid token).
 */
export function createTestWorker(claimsByToken: Record<string, RunnerAuthClaims | null> = {}): TestContext {
  const verifier: IdTokenVerifier = {
    verify: async (idToken: string) => {
      if (idToken in claimsByToken) return claimsByToken[idToken];
      const match = idToken.match(/^token-(.+)$/);
      if (match) {
        const email = match[1];
        return { uid: `uid-${email}`, email, emailVerified: true };
      }
      return null;
    },
  };
  const worker = createWorker({ verifier: () => verifier });
  const env = testEnv();
  return {
    worker,
    env,
    fetch: (url: string, init?: RequestInit) => {
      const fullUrl = url.startsWith("http") ? url : `${BASE}${url}`;
      return worker.fetch(new Request(fullUrl, init), env);
    },
  };
}

/**
 * Logs a runner in through the session exchange (spec #67): POST
 * /api/auth/session with a stub token, read the set-cookie header. The token
 * defaults to `token-<email>`, which the default stub verifier maps to
 * verified claims for that email. Returns the session cookie value.
 */
export async function loginRunner(
  ctx: TestContext,
  email: string,
  options: { uid?: string; emailVerified?: boolean; token?: string } = {}
): Promise<string> {
  const token = options.token ?? `token-${email}`;
  const res = await ctx.fetch("/api/auth/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken: token }),
  });
  expect(res.status).toBe(200);
  const cookie = sessionCookieOf(res);
  expect(cookie).toBeTruthy();
  return cookie!;
}
