// Runner authentication: Firebase ID-token exchange (spec #67, ADR-0004) and
// opaque session tokens in an HttpOnly cookie backed by a D1 sessions row.
// Vocabulary follows GLOSSARY.md; TTLs and the Runner mapping rule live in
// @rundex/domain.
//
// ID-token verification is the injected seam: handlers take an IdTokenVerifier
// parameter — production wires the JWKS verifier from firebaseVerify.ts (see
// src/index.ts), tests stub it (test/session.test.ts).

import { SESSION_TTL_MS, resolveRunnerMapping, type RunnerAuthClaims } from "@rundex/domain";
import {
  createSession,
  deleteSession,
  getRunnerByEmail,
  getRunnerByFirebaseUid,
  getRunnerById,
  getValidSessionByTokenHash,
  insertRunner,
  updateRunnerDisplayName,
  updateRunnerFirebaseUid,
  type Runner,
} from "@rundex/db";
import { clearSessionCookie, getCookie, notAuthenticated, sessionCookie, sha256Hex } from "./http";
import { buildRunnerProgress } from "./progress";

export interface AuthEnv {
  DB: D1Database;
  ENVIRONMENT: string;
  /** Firebase project id — issuer/audience of the production ID-token verifier (spec #67). */
  FIREBASE_PROJECT_ID: string;
}

/**
 * The ID-token verification seam (spec #67): verifies a Firebase ID token and
 * returns its Runner-relevant claims, or null when the token is invalid,
 * expired, or fails any check (signature, issuer, audience). Verification
 * failure maps to null — implementations handle their own errors (the
 * production verifier in firebaseVerify.ts catches JWKS/network failures and
 * returns null); the endpoint answers 401 for a null claims result.
 */
export interface IdTokenVerifier {
  verify(idToken: string): Promise<RunnerAuthClaims | null>;
}

export const SESSION_COOKIE = "rundex_session";
const DISPLAY_NAME_MAX = 50;
/** QR scan tokens are URL-safe random hex; shared with the /scan/<token> route. */
export const SCAN_TOKEN_RE = /^[A-Za-z0-9_-]{1,128}$/;

/** Opaque random token, URL-safe (goes into links and cookies). */
export function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function sessionCookieFromRequest(request: Request): string | null {
  return getCookie(request, SESSION_COOKIE);
}

function invalidToken(): Response {
  return Response.json({ error: "invalid_token" }, { status: 401 });
}

/**
 * Takeover-guard refusal (spec #67 story 8): the ID token itself verified
 * fine, but its unverified email matches an existing Runner, so no session is
 * issued. Distinct from invalid_token on purpose (review fix, spec #67) —
 * 403 rather than 401 because authentication succeeded and the refusal is a
 * policy decision; the SPA maps the code to a dedicated bilingual message.
 */
function emailNotVerified(): Response {
  return Response.json({ error: "email_not_verified" }, { status: 403 });
}

/**
 * POST /api/auth/session — body { idToken }. Exchanges a Firebase ID token
 * for the D1-backed HttpOnly session cookie (spec #67, ADR-0004): the SPA
 * signs in with Firebase, then posts the ID token here once; the cookie is
 * the only session afterwards (30-day TTL unchanged).
 *
 * The token is verified by the injected IdTokenVerifier. On valid claims the
 * Runner mapping rule (@rundex/domain resolveRunnerMapping) resolves the
 * Runner — by firebase_uid first, else by verified email (the uid is
 * backfilled), else a new Runner is created — and a session row plus the
 * rundex_session cookie are issued. Every token failure (malformed body,
 * missing token, invalid/expired token) answers 401 { error: "invalid_token" }
 * with no cookie. One refusal is distinct: a verified token whose UNverified
 * email matches an existing Runner (takeover guard) answers 403
 * { error: "email_not_verified" } — also with no cookie.
 */
export async function handleSession(request: Request, env: AuthEnv, verifier: IdTokenVerifier): Promise<Response> {
  let idToken = "";
  try {
    const body = (await request.json()) as { idToken?: unknown };
    if (typeof body.idToken === "string") idToken = body.idToken;
  } catch {
    // Malformed JSON body — treated as an invalid token below.
  }
  // Verification failure maps to null inside the verifier implementation
  // (single error-handling layer, spec #67 review) — a null claims result
  // means 401 invalid_token below.
  const claims = idToken ? await verifier.verify(idToken) : null;
  if (!claims) return invalidToken();

  // Runner identity is keyed by email (GLOSSARY.md); normalize the claim
  // (trimmed, lowercased) so email matching is case-insensitive.
  const normalized: RunnerAuthClaims = { ...claims, email: claims.email.trim().toLowerCase() };

  const byUid = await getRunnerByFirebaseUid(env.DB, normalized.uid);
  const byEmail = await getRunnerByEmail(env.DB, normalized.email);
  const mapping = resolveRunnerMapping(normalized, { byUid, byEmail });

  let runner: Runner;
  switch (mapping.kind) {
    case "existing":
      runner = mapping.runner;
      break;
    case "link":
      // Verified email matches an existing Runner (same person, different
      // sign-in method — spec #67 story 7): backfill the Firebase uid so the
      // next sign-in resolves by uid.
      await updateRunnerFirebaseUid(env.DB, mapping.runner.id, normalized.uid);
      runner = mapping.runner;
      break;
    case "create": {
      if (byEmail) {
        // Unverified email claim matching an existing Runner: the mapping rule
        // refuses to link it (account-takeover guard, spec #67 story 8), and
        // runners.email is UNIQUE so a second Runner with that email cannot be
        // created either. Refuse the sign-in rather than attach a session to
        // the existing Runner — with a distinct error code the SPA can explain
        // the refusal (use the original sign-in method) instead of showing a
        // generic "invalid token" failure.
        console.warn(`[rundex] refused unverified-email sign-in matching runner ${byEmail.id}`);
        return emailNotVerified();
      }
      const id = crypto.randomUUID();
      await insertRunner(env.DB, { id, email: mapping.email, firebaseUid: normalized.uid });
      runner = { id, email: mapping.email, displayName: null, firebaseUid: normalized.uid };
      break;
    }
  }

  const now = new Date();
  const sessionToken = randomToken();
  await createSession(env.DB, {
    id: await sha256Hex(sessionToken),
    runnerId: runner.id,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
  });

  // Secure in production, like the club cookie (plain HTTP on localhost dev).
  const secure = env.ENVIRONMENT === "production";
  return Response.json(
    { status: "ok" },
    {
      status: 200,
      headers: { "set-cookie": sessionCookie(SESSION_COOKIE, sessionToken, Math.floor(SESSION_TTL_MS / 1000), secure) },
    }
  );
}

/** Resolves the session cookie to a Runner, or null when logged out/expired. */
export async function currentRunner(request: Request, env: AuthEnv): Promise<Runner | null> {
  const token = sessionCookieFromRequest(request);
  if (!token) return null;
  const session = await getValidSessionByTokenHash(env.DB, await sha256Hex(token), new Date().toISOString());
  if (!session) return null;
  return getRunnerById(env.DB, session.runnerId);
}

/** Checklist entry: one Run Club of the current Edition and whether the runner collected its Stamp. */
export interface ChecklistEntry {
  clubId: string;
  name: string;
  collected: boolean;
}

/**
 * GET /api/me — the logged-in Runner's profile: email + display name, plus
 * the current Edition with its lifecycle status (ticket #9) and the runner's
 * checklist of that edition. The edition/checklist/completion payload is the
 * shared runner-progress builder (ticket #7), so /api/me and /api/me/progress
 * cannot drift apart. Stamps are scoped per edition, so a new edition starts
 * with an empty checklist for an existing account; once the edition has ended,
 * scanning is rejected and this checklist/completion state is frozen.
 */
export async function handleMe(request: Request, env: AuthEnv): Promise<Response> {
  const runner = await currentRunner(request, env);
  if (!runner) return notAuthenticated();

  const progress = await buildRunnerProgress(env.DB, runner.id);
  const checklist: ChecklistEntry[] = progress.clubs.map((club) => ({
    clubId: club.id,
    name: club.name,
    collected: club.collected,
  }));

  return Response.json({
    email: runner.email,
    displayName: runner.displayName,
    edition: progress.edition,
    checklist,
    completed: progress.completed,
  });
}

/** POST /api/me/display-name — body { displayName }. Sets the profile name. */
export async function handleDisplayName(request: Request, env: AuthEnv): Promise<Response> {
  const runner = await currentRunner(request, env);
  if (!runner) return notAuthenticated();

  let displayName: string;
  try {
    const body = (await request.json()) as { displayName?: unknown };
    displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
  } catch {
    return Response.json({ error: "invalid_display_name", message: "Send a JSON body with a displayName." }, { status: 400 });
  }
  if (!displayName || displayName.length > DISPLAY_NAME_MAX) {
    return Response.json(
      { error: "invalid_display_name", message: `Display name must be 1–${DISPLAY_NAME_MAX} characters.` },
      { status: 400 }
    );
  }

  await updateRunnerDisplayName(env.DB, runner.id, displayName);
  return Response.json({ email: runner.email, displayName });
}

/** POST /api/auth/logout — deletes the D1 session row and clears the cookie. */
export async function handleLogout(request: Request, env: AuthEnv): Promise<Response> {
  const token = sessionCookieFromRequest(request);
  if (token) await deleteSession(env.DB, await sha256Hex(token));
  const secure = env.ENVIRONMENT === "production";
  return Response.json({ status: "ok" }, { headers: { "set-cookie": clearSessionCookie(SESSION_COOKIE, secure) } });
}
