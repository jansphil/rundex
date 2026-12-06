import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env, SELF } from "cloudflare:test";

// Injected by vitest.config.ts (workerd cannot import files outside its root).
const migrations = __RUNDEX_MIGRATIONS__.map((m) => ({
  name: m.name,
  queries: m.sql
    .split(";")
    .map((q) => q.trim())
    .filter(Boolean),
}));

// HTTP-level e2e seam for runner magic-link auth (ticket #3): drive the
// worker like a browser — request a magic link, follow the verify redirect,
// reuse the session cookie across requests — against local D1.

beforeAll(async () => {
  await applyD1Migrations(env.DB, migrations);
});

const BASE = "http://localhost";

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

interface MagicLinkResponse {
  status: string;
  message?: string;
  devMagicLink?: string;
}

async function requestMagicLink(email: string): Promise<Response> {
  return SELF.fetch(`${BASE}/api/auth/magic-link`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

/** The dev fallback (no SMTP2GO_API_KEY in tests) returns the link in the body. */
async function requestMagicLinkAndGetLink(email: string): Promise<string> {
  const res = await requestMagicLink(email);
  expect(res.status).toBe(200);
  const body = (await res.json()) as MagicLinkResponse;
  expect(body.status).toBe("ok");
  expect(body.devMagicLink).toBeDefined();
  return body.devMagicLink as string;
}

function verifyUrl(token: string): string {
  return `${BASE}/api/auth/verify?token=${encodeURIComponent(token)}`;
}

function tokenOf(magicLinkUrl: string): string {
  return new URL(magicLinkUrl).searchParams.get("token") as string;
}

/** Follows the magic link like a browser click, without auto-following redirects. */
async function clickMagicLink(magicLinkUrl: string): Promise<Response> {
  return SELF.fetch(verifyUrl(tokenOf(magicLinkUrl)), { redirect: "manual" });
}

function sessionCookieOf(res: Response): string | null {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return null;
  const match = setCookie.match(/rundex_session=([^;]+)/);
  return match ? match[1] : null;
}

async function me(cookie: string | null): Promise<Response> {
  return SELF.fetch(`${BASE}/api/me`, {
    headers: cookie ? { cookie: `rundex_session=${cookie}` } : {},
  });
}

describe("runner magic-link auth (ticket #3)", () => {
  it("happy path: request link, log in by clicking it, account auto-created", async () => {
    const magicLink = await requestMagicLinkAndGetLink("lena@example.com");

    const res = await clickMagicLink(magicLink);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");

    const setCookie = res.headers.get("set-cookie");
    expect(setCookie).toContain("rundex_session=");
    expect(setCookie).toContain("HttpOnly");
    const cookie = sessionCookieOf(res);
    expect(cookie).not.toBeNull();

    // Session works on a later visit (cookie only, no other state).
    const profile = await me(cookie);
    expect(profile.status).toBe(200);
    const body = (await profile.json()) as { email: string; displayName: string | null };
    expect(body.email).toBe("lena@example.com");
    expect(body.displayName).toBeNull();

    // Account was auto-created on first login and the session is backed by a D1 row.
    const runner = await env.DB.prepare("SELECT id, email FROM runners WHERE email = ?")
      .bind("lena@example.com")
      .first<{ id: string; email: string }>();
    expect(runner).not.toBeNull();
    const sessionCount = await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE runner_id = ?")
      .bind(runner!.id)
      .first<{ n: number }>();
    expect(sessionCount?.n).toBe(1);
  });

  it("rejects an invalid email address", async () => {
    const res = await requestMagicLink("not-an-email");
    expect(res.status).toBe(400);
  });

  it("rejects a magic link on second use (single-use)", async () => {
    const magicLink = await requestMagicLinkAndGetLink("max@example.com");

    const first = await clickMagicLink(magicLink);
    expect(first.status).toBe(302);
    expect(first.headers.get("location")).toBe("/");
    expect(sessionCookieOf(first)).not.toBeNull();

    const second = await clickMagicLink(magicLink);
    expect(second.status).toBe(302);
    expect(second.headers.get("location")).toContain("auth=used");
    expect(sessionCookieOf(second)).toBeNull();

    // No session was created by the second attempt.
    expect((await me(null)).status).toBe(401);
  });

  it("keeps a pending scan token in the rejection redirect when verify fails", async () => {
    // The SPA submits the pending scan token with the magic-link request, so
    // the verify link carries ?scan=... — a failed verify must not drop it.
    const res = await SELF.fetch(`${BASE}/api/auth/magic-link`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "scanfail@example.com", scan: "token-scan-fail" }),
    });
    expect(res.status).toBe(200);
    const magicLink = ((await res.json()) as MagicLinkResponse).devMagicLink as string;
    expect(new URL(magicLink).searchParams.get("scan")).toBe("token-scan-fail");

    // First use succeeds and redirects to the scan target.
    const first = await SELF.fetch(magicLink, { redirect: "manual" });
    expect(first.status).toBe(302);
    expect(first.headers.get("location")).toBe("/scan/token-scan-fail");

    // Second use fails — the rejection redirect still carries the scan token,
    // so the SPA can re-offer the pending stamp instead of losing it.
    const second = await SELF.fetch(magicLink, { redirect: "manual" });
    expect(second.status).toBe(302);
    expect(second.headers.get("location")).toBe("/?auth=used&scan=token-scan-fail");
    expect(sessionCookieOf(second)).toBeNull();

    // An unknown token with a scan param keeps it in the invalid redirect too.
    const unknown = await SELF.fetch(`${BASE}/api/auth/verify?token=nope&scan=token-scan-fail`, { redirect: "manual" });
    expect(unknown.status).toBe(302);
    expect(unknown.headers.get("location")).toBe("/?auth=invalid&scan=token-scan-fail");
  });

  it("rejects an expired magic link (~15 min validity)", async () => {
    // Seed an already-expired link directly: raw token known to the test.
    const token = "expired-test-token";
    const tokenHash = await sha256Hex(token);
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO magic_links (id, token_hash, email, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, ?, NULL)"
    )
      .bind(
        "ml-expired",
        tokenHash,
        "old@example.com",
        new Date(now - 20 * 60 * 1000).toISOString(),
        new Date(now - 5 * 60 * 1000).toISOString()
      )
      .run();

    const res = await SELF.fetch(verifyUrl(token), { redirect: "manual" });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("auth=expired");
    expect(sessionCookieOf(res)).toBeNull();
  });

  it("rejects an unknown magic link token", async () => {
    const res = await SELF.fetch(verifyUrl("no-such-token"), { redirect: "manual" });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("auth=invalid");
    expect(sessionCookieOf(res)).toBeNull();
  });

  it("session persists across visits and logout ends it", async () => {
    const magicLink = await requestMagicLinkAndGetLink("persistent@example.com");
    const login = await clickMagicLink(magicLink);
    const cookie = sessionCookieOf(login);
    expect(cookie).not.toBeNull();

    // A later visit with just the cookie is still authenticated.
    expect((await me(cookie)).status).toBe(200);

    const logout = await SELF.fetch(`${BASE}/api/auth/logout`, {
      method: "POST",
      headers: { cookie: `rundex_session=${cookie}` },
    });
    expect(logout.status).toBe(200);
    expect(logout.headers.get("set-cookie")).toContain("rundex_session=");

    // The old cookie no longer works and the D1 session row is gone.
    expect((await me(cookie)).status).toBe(401);
    const sessionHash = await sha256Hex(cookie as string);
    const row = await env.DB.prepare("SELECT id FROM sessions WHERE id = ?").bind(sessionHash).first();
    expect(row).toBeNull();
  });

  it("runner can set and see their display name on the profile", async () => {
    const magicLink = await requestMagicLinkAndGetLink("nadia@example.com");
    const login = await clickMagicLink(magicLink);
    const cookie = sessionCookieOf(login) as string;

    const setName = await SELF.fetch(`${BASE}/api/me/display-name`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: `rundex_session=${cookie}` },
      body: JSON.stringify({ displayName: "Nadia" }),
    });
    expect(setName.status).toBe(200);

    const profile = await me(cookie);
    const body = (await profile.json()) as { email: string; displayName: string | null };
    expect(body.displayName).toBe("Nadia");
  });

  it("rejects display-name updates without a session or with an empty name", async () => {
    expect(
      (
        await SELF.fetch(`${BASE}/api/me/display-name`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ displayName: "Ghost" }),
        })
      ).status
    ).toBe(401);

    const magicLink = await requestMagicLinkAndGetLink("empty@example.com");
    const login = await clickMagicLink(magicLink);
    const cookie = sessionCookieOf(login) as string;
    const res = await SELF.fetch(`${BASE}/api/me/display-name`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: `rundex_session=${cookie}` },
      body: JSON.stringify({ displayName: "   " }),
    });
    expect(res.status).toBe(400);
  });

  it("GET /api/me without a cookie is 401", async () => {
    const res = await me(null);
    expect(res.status).toBe(401);
  });
});
