// Runner authentication: email magic links (single-use, ~15 min) and opaque
// session tokens in an HttpOnly cookie backed by a D1 sessions row.
// Vocabulary follows GLOSSARY.md; TTLs and validity rules live in @rundex/domain.

import {
  MAGIC_LINK_TTL_MS,
  SESSION_TTL_MS,
  berlinDate,
  editionStatus,
  magicLinkStatus,
  type EditionStatus,
} from "@rundex/domain";
import {
  createMagicLink,
  createSession,
  deleteSession,
  getClubsForEdition,
  getCurrentEdition,
  getMagicLinkByTokenHash,
  getRunnerByEmail,
  getRunnerById,
  getStampsForRunner,
  getValidSessionByTokenHash,
  insertRunner,
  markMagicLinkUsed,
  updateRunnerDisplayName,
  type Runner,
} from "@rundex/db";

export interface AuthEnv {
  DB: D1Database;
  ENVIRONMENT: string;
  SMTP2GO_API_KEY?: string;
  MAIL_FROM?: string;
  APP_URL?: string;
}

export const SESSION_COOKIE = "rundex_session";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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

/** Tokens are stored hashed (SHA-256 hex); the raw token never touches D1. */
export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sessionCookie(token: string, maxAgeSeconds: number): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;
}

export function sessionCookieFromRequest(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  const match = header.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  return match ? match[1] : null;
}

function redirect(location: string, setCookie?: string): Response {
  const headers = new Headers({ location });
  if (setCookie) headers.set("set-cookie", setCookie);
  return new Response(null, { status: 302, headers });
}

/**
 * POST /api/auth/magic-link — body { email, scan? }. Always answers 200 for a
 * well-formed email (the account is auto-created on first login, so there is
 * nothing to enumerate). The optional `scan` token (a /scan/<token> QR that
 * was opened while logged out, ticket #5) is carried into the verify link so
 * the stamp is applied right after login. In dev without SMTP2GO_API_KEY the
 * link is written to the worker log and returned as devMagicLink.
 */
export async function handleMagicLinkRequest(request: Request, env: AuthEnv): Promise<Response> {
  let email: string;
  let scan: string | null = null;
  try {
    const body = (await request.json()) as { email?: unknown; scan?: unknown };
    email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (typeof body.scan === "string" && SCAN_TOKEN_RE.test(body.scan)) scan = body.scan;
  } catch {
    return Response.json({ error: "invalid_email", message: "Send a JSON body with an email address." }, { status: 400 });
  }
  if (!EMAIL_PATTERN.test(email)) {
    return Response.json({ error: "invalid_email", message: "That does not look like an email address." }, { status: 400 });
  }

  const now = new Date();
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  await createMagicLink(env.DB, {
    id: crypto.randomUUID(),
    tokenHash,
    email,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + MAGIC_LINK_TTL_MS).toISOString(),
  });

  const baseUrl = env.APP_URL ?? new URL(request.url).origin;
  const scanParam = scan ? `&scan=${encodeURIComponent(scan)}` : "";
  const magicLink = `${baseUrl}/api/auth/verify?token=${encodeURIComponent(token)}${scanParam}`;

  let devMagicLink: string | undefined;
  if (env.SMTP2GO_API_KEY) {
    try {
      await sendMagicLinkEmail(env, email, magicLink);
    } catch (err) {
      console.error(`[rundex] failed to send magic link to ${email}:`, err);
      return Response.json({ error: "email_failed", message: "Could not send the email — please try again." }, { status: 500 });
    }
  } else {
    // Dev fallback: no email API key configured, log the link to the worker log.
    console.log(`[rundex dev] magic link for ${email}: ${magicLink}`);
    devMagicLink = magicLink;
  }

  return Response.json({
    status: "ok",
    message: "If this email can join rundex, a magic link is on its way — check your inbox.",
    ...(devMagicLink ? { devMagicLink } : {}),
  });
}

/**
 * GET /api/auth/verify?token=...&scan=... — the emailed link. Redeems a
 * single-use magic link, auto-creates the Runner account on first login, sets
 * the HttpOnly session cookie and redirects to the app — or back to
 * /scan/<token> when a pending scan token was carried through (ticket #5), so
 * the stamp is applied right after login. Rejections redirect with a clear
 * ?auth= reason for the UI to show.
 */
export async function handleVerify(request: Request, env: AuthEnv): Promise<Response> {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  const scan = url.searchParams.get("scan");
  const scanTarget = scan && SCAN_TOKEN_RE.test(scan) ? `/scan/${scan}` : null;
  if (!token) return redirect("/?auth=invalid");

  const tokenHash = await sha256Hex(token);
  const link = await getMagicLinkByTokenHash(env.DB, tokenHash);
  const status = magicLinkStatus(link, new Date());

  if (status === "unknown") return redirect("/?auth=invalid");
  if (status === "used") return redirect("/?auth=used");
  if (status === "expired") return redirect("/?auth=expired");

  const now = new Date();
  const nowIso = now.toISOString();
  await markMagicLinkUsed(env.DB, link!.id, nowIso);

  // Auto-create the account on first login.
  let runner = await getRunnerByEmail(env.DB, link!.email);
  if (!runner) {
    await insertRunner(env.DB, { id: crypto.randomUUID(), email: link!.email });
    runner = await getRunnerByEmail(env.DB, link!.email);
  }

  const sessionToken = randomToken();
  await createSession(env.DB, {
    id: await sha256Hex(sessionToken),
    runnerId: runner!.id,
    createdAt: nowIso,
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
  });

  return redirect(scanTarget ?? "/", sessionCookie(sessionToken, Math.floor(SESSION_TTL_MS / 1000)));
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
 * checklist of that edition. Stamps are scoped per edition, so a new edition
 * starts with an empty checklist for an existing account; once the edition has
 * ended, scanning is rejected and this checklist/completion state is frozen.
 * Completion is derived from the stamps table (all clubs collected).
 */
export async function handleMe(request: Request, env: AuthEnv): Promise<Response> {
  const runner = await currentRunner(request, env);
  if (!runner) return Response.json({ error: "not_authenticated", message: "Log in with a magic link first." }, { status: 401 });

  const now = new Date();
  const edition = await getCurrentEdition(env.DB, berlinDate(now));
  let status: EditionStatus | null = null;
  let checklist: ChecklistEntry[] = [];
  let completed = false;
  if (edition) {
    status = editionStatus(edition, now);
    const clubs = await getClubsForEdition(env.DB, edition.id);
    const stamps = await getStampsForRunner(env.DB, runner.id, edition.id);
    const collectedClubIds = new Set(stamps.map((s) => s.clubId));
    checklist = clubs.map((club) => ({ clubId: club.id, name: club.name, collected: collectedClubIds.has(club.id) }));
    completed = checklist.length > 0 && checklist.every((entry) => entry.collected);
  }

  return Response.json({
    email: runner.email,
    displayName: runner.displayName,
    edition: edition ? { ...edition, status } : null,
    checklist,
    completed,
  });
}

/** POST /api/me/display-name — body { displayName }. Sets the profile name. */
export async function handleDisplayName(request: Request, env: AuthEnv): Promise<Response> {
  const runner = await currentRunner(request, env);
  if (!runner) return Response.json({ error: "not_authenticated", message: "Log in with a magic link first." }, { status: 401 });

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
  return Response.json({ status: "ok" }, { headers: { "set-cookie": clearSessionCookie() } });
}

/** Magic-link email via SMTP2GO (ADR 0001). Only called when an API key is set. */
async function sendMagicLinkEmail(env: AuthEnv, to: string, magicLink: string): Promise<void> {
  const from = env.MAIL_FROM ?? "rundex@paoburunning.com";
  const res = await fetch("https://api.smtp2go.com/v3/email/send", {
    method: "POST",
    headers: { "content-type": "application/json", "api-key": env.SMTP2GO_API_KEY as string },
    body: JSON.stringify({
      sender: from,
      to: [to],
      subject: "Your rundex magic link",
      text: `Log in to rundex — gotta run 'em all — with this magic link (single-use, valid ~15 minutes):\n\n${magicLink}\n\nIf you did not request this, you can ignore this email.`,
      html: `<p>Log in to <strong>rundex</strong> — gotta run 'em all — with this magic link (single-use, valid ~15 minutes):</p><p><a href="${magicLink}">${magicLink}</a></p><p>If you did not request this, you can ignore this email.</p>`,
    }),
  });
  if (!res.ok) {
    throw new Error(`SMTP2GO email/send returned ${res.status}: ${await res.text()}`);
  }
}
