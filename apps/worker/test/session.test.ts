import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env } from "cloudflare:test";
import type { RunnerAuthClaims } from "@rundex/domain";
import { createWorker, type Env } from "../src/index";
import type { IdTokenVerifier } from "../src/auth";

// Injected by vitest.config.ts (workerd cannot import files outside its root).
const migrations = __RUNDEX_MIGRATIONS__.map((m) => ({
  name: m.name,
  queries: m.sql
    .split(";")
    .map((q) => q.trim())
    .filter(Boolean),
}));

// HTTP-level seam for the Firebase ID-token session exchange (spec #67,
// ticket #71): drive the worker like the SPA does — POST the ID token, read
// the set-cookie header, reuse the cookie against the session-scoped API —
// against local D1. ID-token verification is the one injected seam: tests
// stub the verifier, production wires the JWKS verifier (firebaseVerify.ts).

beforeAll(async () => {
  await applyD1Migrations(env.DB, migrations);
});

const BASE = "http://localhost";

/** Stub IdTokenVerifier: maps a token string to its claims (missing → null). */
function stubVerifier(claimsByToken: Record<string, RunnerAuthClaims>): IdTokenVerifier {
  return { verify: async (idToken: string) => claimsByToken[idToken] ?? null };
}

const testEnv = (): Env => ({
  DB: env.DB,
  ASSETS: env.ASSETS,
  ENVIRONMENT: "development",
  FIREBASE_PROJECT_ID: "test-project",
});

type Worker = ReturnType<typeof createWorker>;

function postSession(worker: Worker, rawBody: string): Promise<Response> {
  return worker.fetch(
    new Request(`${BASE}/api/auth/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: rawBody,
    }),
    testEnv()
  );
}

function sessionCookieOf(res: Response): string | null {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return null;
  const match = setCookie.match(/rundex_session=([^;]+)/);
  return match ? match[1] : null;
}

/** Tests share one D1 database within this file, so compare counts. */
async function countSessions(): Promise<number> {
  const row = await env.DB.prepare("SELECT COUNT(*) AS count FROM sessions").first<{ count: number }>();
  return row?.count ?? 0;
}

describe("POST /api/auth/session (spec #67, ticket #71)", () => {
  it("exchanges a valid verified ID token for a session cookie and creates the Runner", async () => {
    const worker = createWorker({
      verifier: stubVerifier({
        "token-lena": { uid: "uid-lena", email: "lena@example.com", emailVerified: true },
      }),
    });

    const res = await postSession(worker, JSON.stringify({ idToken: "token-lena" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("HttpOnly");
    const cookie = sessionCookieOf(res);
    expect(cookie).toBeTruthy();

    // The Runner is created with the Firebase uid, and a session row exists.
    const runner = await env.DB
      .prepare("SELECT id, email, firebase_uid FROM runners WHERE email = ?")
      .bind("lena@example.com")
      .first<{ id: string; email: string; firebase_uid: string | null }>();
    expect(runner?.firebase_uid).toBe("uid-lena");
    const session = await env.DB
      .prepare("SELECT runner_id FROM sessions WHERE runner_id = ?")
      .bind(runner!.id)
      .first();
    expect(session).not.toBeNull();

    // The cookie resolves against the existing session-scoped API.
    const me = await worker.fetch(
      new Request(`${BASE}/api/me`, { headers: { cookie: `rundex_session=${cookie}` } }),
      testEnv()
    );
    expect(me.status).toBe(200);
    expect(((await me.json()) as { email: string }).email).toBe("lena@example.com");
  });

  it("same Firebase uid again → same Runner, no duplicate", async () => {
    const worker = createWorker({
      verifier: stubVerifier({
        "token-max": { uid: "uid-max", email: "max@example.com", emailVerified: true },
      }),
    });

    const first = await postSession(worker, JSON.stringify({ idToken: "token-max" }));
    const second = await postSession(worker, JSON.stringify({ idToken: "token-max" }));
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    const { count } = (await env.DB
      .prepare("SELECT COUNT(*) AS count FROM runners WHERE email = ?")
      .bind("max@example.com")
      .first<{ count: number }>())!;
    expect(count).toBe(1);
  });

  it("verified email matching an existing Runner → links and backfills the uid", async () => {
    // Existing Runner from before the Firebase cutover (no firebase_uid yet).
    await env.DB
      .prepare("INSERT INTO runners (id, email, display_name, firebase_uid) VALUES (?, ?, NULL, NULL)")
      .bind("runner-nadia", "nadia@example.com")
      .run();
    const worker = createWorker({
      verifier: stubVerifier({
        // Same person signing in via a different method (spec #67 story 7).
        "token-nadia": { uid: "uid-nadia-new", email: "nadia@example.com", emailVerified: true },
      }),
    });

    const res = await postSession(worker, JSON.stringify({ idToken: "token-nadia" }));
    expect(res.status).toBe(200);

    // No second Runner; the existing one now carries the Firebase uid, and
    // the session belongs to that Runner.
    const runners = await env.DB
      .prepare("SELECT id, firebase_uid FROM runners WHERE email = ?")
      .bind("nadia@example.com")
      .all<{ id: string; firebase_uid: string | null }>();
    expect(runners.results).toHaveLength(1);
    expect(runners.results[0].id).toBe("runner-nadia");
    expect(runners.results[0].firebase_uid).toBe("uid-nadia-new");
    const session = await env.DB
      .prepare("SELECT runner_id FROM sessions WHERE runner_id = ?")
      .bind("runner-nadia")
      .first();
    expect(session).not.toBeNull();
  });

  it("invalid token → 401 invalid_token, no cookie, no session", async () => {
    const worker = createWorker({ verifier: stubVerifier({}) });
    const sessionsBefore = await countSessions();

    const res = await postSession(worker, JSON.stringify({ idToken: "token-forged" }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "invalid_token" });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await countSessions()).toBe(sessionsBefore);
  });

  it("malformed body → 401 invalid_token, no cookie", async () => {
    const worker = createWorker({
      verifier: stubVerifier({
        "token-lena": { uid: "uid-lena", email: "lena@example.com", emailVerified: true },
      }),
    });

    const notJson = await postSession(worker, "this is not json");
    expect(notJson.status).toBe(401);
    expect(notJson.headers.get("set-cookie")).toBeNull();

    const noToken = await postSession(worker, JSON.stringify({}));
    expect(noToken.status).toBe(401);
    expect(noToken.headers.get("set-cookie")).toBeNull();
  });

  it("unverified email matching an existing Runner → no link, no session (takeover guard)", async () => {
    await env.DB
      .prepare("INSERT INTO runners (id, email, display_name, firebase_uid) VALUES (?, ?, NULL, NULL)")
      .bind("runner-otto", "otto@example.com")
      .run();
    const worker = createWorker({
      verifier: stubVerifier({
        // Someone registering otto's email without verifying it (story 8).
        "token-attacker": { uid: "uid-attacker", email: "otto@example.com", emailVerified: false },
      }),
    });

    const res = await postSession(worker, JSON.stringify({ idToken: "token-attacker" }));
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();

    // The existing Runner is untouched: no uid backfilled, no session.
    const runner = await env.DB
      .prepare("SELECT firebase_uid FROM runners WHERE id = ?")
      .bind("runner-otto")
      .first<{ firebase_uid: string | null }>();
    expect(runner?.firebase_uid).toBeNull();
    const session = await env.DB
      .prepare("SELECT runner_id FROM sessions WHERE runner_id = ?")
      .bind("runner-otto")
      .first();
    expect(session).toBeNull();
  });
});
