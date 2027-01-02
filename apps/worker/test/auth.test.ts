import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env } from "cloudflare:test";
import { createTestWorker, loginRunner, sessionCookieOf, type TestContext } from "./helpers";
import { sha256Hex } from "../src/http";

// Injected by vitest.config.ts (workerd cannot import files outside its root).
const migrations = __RUNDEX_MIGRATIONS__.map((m) => ({
  name: m.name,
  queries: m.sql
    .split(";")
    .map((q) => q.trim())
    .filter(Boolean),
}));

// HTTP-level seam for Runner auth (spec #67, tickets #71+#72): drive the
// worker like the SPA does — POST a Firebase ID token to /api/auth/session,
// read the set-cookie header, reuse the cookie against the session-scoped
// API — against local D1. ID-token verification is the one injected seam:
// tests stub the IdTokenVerifier via createWorker({ verifier }) (see
// test/helpers.ts), production wires the JWKS verifier (firebaseVerify.ts).
//
// This file consolidates the former test/session.test.ts (ticket #71) and
// the old ticket-#3 auth suite (removed): all Runner-auth behavior tests
// live here.

beforeAll(async () => {
  await applyD1Migrations(env.DB, migrations);
});

/** Tests share one D1 database within this file, so compare counts. */
async function countSessions(): Promise<number> {
  const row = await env.DB.prepare("SELECT COUNT(*) AS count FROM sessions").first<{ count: number }>();
  return row?.count ?? 0;
}

function postSession(ctx: TestContext, rawBody: string): Promise<Response> {
  return ctx.fetch("/api/auth/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: rawBody,
  });
}

function me(ctx: TestContext, cookie: string | null): Promise<Response> {
  return ctx.fetch("/api/me", {
    headers: cookie ? { cookie: `rundex_session=${cookie}` } : {},
  });
}

describe("POST /api/auth/session — token exchange (spec #67)", () => {
  it("exchanges a valid verified ID token for a session cookie and creates the Runner", async () => {
    const ctx = createTestWorker({
      "token-lena": { uid: "uid-lena", email: "lena@example.com", emailVerified: true },
    });

    const res = await postSession(ctx, JSON.stringify({ idToken: "token-lena" }));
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
    const profile = await me(ctx, cookie);
    expect(profile.status).toBe(200);
    expect(((await profile.json()) as { email: string }).email).toBe("lena@example.com");
  });

  it("same Firebase uid again → same Runner, no duplicate", async () => {
    const ctx = createTestWorker({
      "token-max": { uid: "uid-max", email: "max@example.com", emailVerified: true },
    });

    const first = await postSession(ctx, JSON.stringify({ idToken: "token-max" }));
    const second = await postSession(ctx, JSON.stringify({ idToken: "token-max" }));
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
    const ctx = createTestWorker({
      // Same person signing in via a different method (spec #67 story 7).
      "token-nadia": { uid: "uid-nadia-new", email: "nadia@example.com", emailVerified: true },
    });

    const res = await postSession(ctx, JSON.stringify({ idToken: "token-nadia" }));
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

  it("verified email matching a Runner that already has a different uid → keeps the existing uid (no overwrite)", async () => {
    // Runner already linked to a Firebase uid (e.g. from an earlier sign-in).
    await env.DB
      .prepare("INSERT INTO runners (id, email, display_name, firebase_uid) VALUES (?, ?, NULL, ?)")
      .bind("runner-carol", "carol@example.com", "uid-carol-original")
      .run();
    const ctx = createTestWorker({
      // Same verified email, different Firebase uid. The backfill is
      // set-when-absent (spec #67 review): the existing uid must survive.
      "token-carol": { uid: "uid-carol-new", email: "carol@example.com", emailVerified: true },
    });

    const res = await postSession(ctx, JSON.stringify({ idToken: "token-carol" }));
    expect(res.status).toBe(200);

    const runner = await env.DB
      .prepare("SELECT firebase_uid FROM runners WHERE id = ?")
      .bind("runner-carol")
      .first<{ firebase_uid: string | null }>();
    expect(runner?.firebase_uid).toBe("uid-carol-original");
  });

  it("unverified email matching an existing Runner → 403 email_not_verified refusal, no link, no session (takeover guard)", async () => {
    await env.DB
      .prepare("INSERT INTO runners (id, email, display_name, firebase_uid) VALUES (?, ?, NULL, NULL)")
      .bind("runner-otto", "otto@example.com")
      .run();
    const ctx = createTestWorker({
      // Someone registering otto's email without verifying it (story 8).
      // runners.email is UNIQUE, so no second Runner can be created either —
      // the sign-in is refused rather than attaching a session to the
      // existing Runner (defense-in-depth, see #72 addendum). The refusal is
      // distinct from an invalid token (review fix, spec #67): the token
      // itself verified fine, so this is 403 email_not_verified, not 401
      // invalid_token — the SPA shows a dedicated message for it.
      "token-attacker": { uid: "uid-attacker", email: "otto@example.com", emailVerified: false },
    });

    const sessionsBefore = await countSessions();
    const res = await postSession(ctx, JSON.stringify({ idToken: "token-attacker" }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "email_not_verified" });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await countSessions()).toBe(sessionsBefore);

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

  it("invalid token (stub returns null) → 401 invalid_token, no cookie, no session", async () => {
    // Explicitly map the forged token to null (the default stub would
    // auto-verify any `token-<email>` shape).
    const ctx = createTestWorker({ "token-forged": null });
    const sessionsBefore = await countSessions();

    const res = await postSession(ctx, JSON.stringify({ idToken: "token-forged" }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "invalid_token" });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await countSessions()).toBe(sessionsBefore);
  });

  it("malformed body → 401 invalid_token, no cookie", async () => {
    const ctx = createTestWorker({
      "token-lena": { uid: "uid-lena", email: "lena@example.com", emailVerified: true },
    });

    const notJson = await postSession(ctx, "this is not json");
    expect(notJson.status).toBe(401);
    expect(notJson.headers.get("set-cookie")).toBeNull();

    const noToken = await postSession(ctx, JSON.stringify({}));
    expect(noToken.status).toBe(401);
    expect(noToken.headers.get("set-cookie")).toBeNull();
  });
});

describe("session lifecycle over the cookie", () => {
  it("session persists across visits and logout ends it (D1 row deleted)", async () => {
    const ctx = createTestWorker();
    const cookie = await loginRunner(ctx, "persistent@example.com");

    // A later visit with just the cookie is still authenticated.
    expect((await me(ctx, cookie)).status).toBe(200);

    const logout = await ctx.fetch("/api/auth/logout", {
      method: "POST",
      headers: { cookie: `rundex_session=${cookie}` },
    });
    expect(logout.status).toBe(200);
    expect(logout.headers.get("set-cookie")).toContain("rundex_session=");

    // The old cookie no longer works and the D1 session row is gone.
    expect((await me(ctx, cookie)).status).toBe(401);
    const sessionHash = await sha256Hex(cookie);
    const row = await env.DB.prepare("SELECT id FROM sessions WHERE id = ?").bind(sessionHash).first();
    expect(row).toBeNull();
  });

  it("GET /api/me without a cookie → 401", async () => {
    const ctx = createTestWorker();
    const res = await me(ctx, null);
    expect(res.status).toBe(401);
    expect(((await res.json()) as { error: string }).error).toBe("not_authenticated");
  });
});

describe("display name over the cookie (unchanged behavior)", () => {
  it("runner can set and see their display name on the profile", async () => {
    const ctx = createTestWorker();
    const cookie = await loginRunner(ctx, "nadia@example.com");

    const setName = await ctx.fetch("/api/me/display-name", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: `rundex_session=${cookie}` },
      body: JSON.stringify({ displayName: "Nadia" }),
    });
    expect(setName.status).toBe(200);

    const profile = await me(ctx, cookie);
    const body = (await profile.json()) as { email: string; displayName: string | null };
    expect(body.displayName).toBe("Nadia");
  });

  it("rejects display-name updates without a session or with an empty name", async () => {
    const ctx = createTestWorker();

    expect(
      (
        await ctx.fetch("/api/me/display-name", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ displayName: "Ghost" }),
        })
      ).status
    ).toBe(401);

    const cookie = await loginRunner(ctx, "empty@example.com");
    const res = await ctx.fetch("/api/me/display-name", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: `rundex_session=${cookie}` },
      body: JSON.stringify({ displayName: "   " }),
    });
    expect(res.status).toBe(400);
  });
});
