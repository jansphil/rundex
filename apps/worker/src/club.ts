// Run Club account API: shared username + password login (PBKDF2 via
// WebCrypto, see @rundex/domain), opaque HttpOnly-cookie session backed by a
// D1 club_sessions row (distinct from runner sessions), and club-scoped run
// CRUD with strict isolation — a club can only touch its own runs.

import { berlinDateOfIso, berlinRunWindow, verifyClubPassword } from "@rundex/domain";
import { clearSessionCookie, getCookie, sessionCookie, sha256Hex } from "./http";
import {
  deleteClubSession,
  deleteRunForClub,
  getClubSession,
  getRunClubByUsername,
  getRunForClub,
  getRunsForClub,
  insertClubSession,
  insertRun,
  updateRunForClub,
  type Run,
  type RunClub,
} from "@rundex/db";

export const CLUB_SESSION_COOKIE = "rundex_club_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface ClubEnv {
  DB: D1Database;
  ENVIRONMENT: string;
}

export interface ClubAuth {
  club: RunClub;
  tokenHash: string;
}

function randomHex(bytes: number): string {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Secure attribute in production, plain on localhost dev (shared cookie helper). */
function secure(env: ClubEnv): boolean {
  return env.ENVIRONMENT === "production";
}

/** Resolves the club session from the request cookie, or null when absent/expired. */
export async function currentClubAuth(request: Request, env: ClubEnv): Promise<ClubAuth | null> {
  const token = getCookie(request, CLUB_SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const found = await getClubSession(env.DB, tokenHash, new Date().toISOString());
  if (!found) return null;
  return { club: found.club, tokenHash };
}

function publicClub(club: RunClub) {
  return { id: club.id, name: club.name, username: club.username };
}

function publicRun(run: Run) {
  return {
    id: run.id,
    title: run.title,
    // The calendar date is derived from the start instant (Europe/Berlin),
    // never stored separately.
    date: berlinDateOfIso(run.startTime),
    description: run.description,
    startTime: run.startTime,
    endTime: run.endTime,
    meetingPointLabel: run.meetingPointLabel,
    meetingPointAddress: run.meetingPointAddress,
    distance: run.distance,
    pace: run.pace,
    qrToken: run.qrToken,
  };
}

function unauthorized(): Response {
  return Response.json({ error: "not authenticated" }, { status: 401 });
}

export async function handleClubLogin(request: Request, env: ClubEnv): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const username = typeof (body as { username?: unknown })?.username === "string" ? (body as { username: string }).username.trim() : "";
  const password = typeof (body as { password?: unknown })?.password === "string" ? (body as { password: string }).password : "";
  if (!username || !password) {
    return Response.json({ error: "username and password are required" }, { status: 400 });
  }
  const club = await getRunClubByUsername(env.DB, username);
  // Same response for unknown username and wrong password (no account enumeration).
  const passwordOk = club ? await verifyClubPassword(password, club.passwordHash) : false;
  if (!club || !passwordOk) {
    return Response.json({ error: "invalid username or password" }, { status: 401 });
  }
  const token = randomHex(32);
  const now = new Date();
  await insertClubSession(env.DB, {
    id: await sha256Hex(token),
    clubId: club.id,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
  });
  return Response.json(
    { club: publicClub(club) },
    { status: 200, headers: { "set-cookie": sessionCookie(CLUB_SESSION_COOKIE, token, SESSION_TTL_MS / 1000, secure(env)) } }
  );
}

export async function handleClubLogout(request: Request, env: ClubEnv): Promise<Response> {
  const auth = await currentClubAuth(request, env);
  if (auth) await deleteClubSession(env.DB, auth.tokenHash);
  return new Response(null, {
    status: 204,
    headers: { "set-cookie": clearSessionCookie(CLUB_SESSION_COOKIE, secure(env)) },
  });
}

export async function handleClubMe(request: Request, env: ClubEnv): Promise<Response> {
  const auth = await currentClubAuth(request, env);
  if (!auth) return unauthorized();
  return Response.json({ club: publicClub(auth.club) });
}

export async function handleListRuns(request: Request, env: ClubEnv): Promise<Response> {
  const auth = await currentClubAuth(request, env);
  if (!auth) return unauthorized();
  const runs = await getRunsForClub(env.DB, auth.club.id);
  return Response.json({ runs: runs.map(publicRun) });
}

interface RunBody {
  title: string;
  date: string;
  start: string;
  end: string;
  description: string | null;
  meetingPointLabel: string | null;
  meetingPointAddress: string | null;
  distance: string | null;
  pace: string | null;
}

/** Max length of a run's short description (GLOSSARY.md: Run). */
export const MAX_RUN_DESCRIPTION_LENGTH = 200;

const optionalText = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

/** Validates a run payload; times are HH:MM local Europe/Berlin on `date`. */
function parseRunBody(body: unknown): { run: RunBody; window: { startTime: string; endTime: string } } | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  const title = typeof b.title === "string" ? b.title.trim() : "";
  const date = typeof b.date === "string" ? b.date : "";
  const start = typeof b.startTime === "string" ? b.startTime : "";
  const end = typeof b.endTime === "string" ? b.endTime : "";
  const description = optionalText(b.description);
  if (description !== null && description.length > MAX_RUN_DESCRIPTION_LENGTH) return null;
  const meetingPointLabel = optionalText(b.meetingPointLabel);
  const meetingPointAddress = optionalText(b.meetingPointAddress);
  // Distance and pace are optional free text (e.g. "5 km", "6:00-7:00 min/km").
  const distance = optionalText(b.distance);
  const pace = optionalText(b.pace);
  if (!title || !date || !start || !end) return null;
  const window = berlinRunWindow(date, start, end);
  if (!window) return null;
  return { run: { title, date, start, end, description, meetingPointLabel, meetingPointAddress, distance, pace }, window };
}

async function readRunBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function handleCreateRun(request: Request, env: ClubEnv): Promise<Response> {
  const auth = await currentClubAuth(request, env);
  if (!auth) return unauthorized();
  const parsed = parseRunBody(await readRunBody(request));
  if (!parsed) {
    return Response.json(
      { error: "title, date, startTime and endTime are required; endTime must be after startTime (Europe/Berlin)" },
      { status: 400 }
    );
  }
  const run: Run = {
    id: crypto.randomUUID(),
    clubId: auth.club.id,
    title: parsed.run.title,
    description: parsed.run.description,
    startTime: parsed.window.startTime,
    endTime: parsed.window.endTime,
    meetingPointLabel: parsed.run.meetingPointLabel,
    meetingPointAddress: parsed.run.meetingPointAddress,
    distance: parsed.run.distance,
    pace: parsed.run.pace,
    qrToken: randomHex(32), // unique QR scan token, generated at creation
  };
  await insertRun(env.DB, run);
  return Response.json(publicRun(run), { status: 201 });
}

export async function handleGetRun(request: Request, env: ClubEnv, runId: string): Promise<Response> {
  const auth = await currentClubAuth(request, env);
  if (!auth) return unauthorized();
  // Scoped by club: another club's run is indistinguishable from a nonexistent one.
  const run = await getRunForClub(env.DB, auth.club.id, runId);
  if (!run) return Response.json({ error: "run not found" }, { status: 404 });
  return Response.json(publicRun(run));
}

export async function handleUpdateRun(request: Request, env: ClubEnv, runId: string): Promise<Response> {
  const auth = await currentClubAuth(request, env);
  if (!auth) return unauthorized();
  const existing = await getRunForClub(env.DB, auth.club.id, runId);
  if (!existing) return Response.json({ error: "run not found" }, { status: 404 });
  const parsed = parseRunBody(await readRunBody(request));
  if (!parsed) {
    return Response.json(
      { error: "title, date, startTime and endTime are required; endTime must be after startTime (Europe/Berlin)" },
      { status: 400 }
    );
  }
  await updateRunForClub(env.DB, auth.club.id, runId, {
    title: parsed.run.title,
    description: parsed.run.description,
    startTime: parsed.window.startTime,
    endTime: parsed.window.endTime,
    meetingPointLabel: parsed.run.meetingPointLabel,
    meetingPointAddress: parsed.run.meetingPointAddress,
    distance: parsed.run.distance,
    pace: parsed.run.pace,
  });
  const updated = await getRunForClub(env.DB, auth.club.id, runId);
  return Response.json(publicRun(updated!));
}

export async function handleDeleteRun(request: Request, env: ClubEnv, runId: string): Promise<Response> {
  const auth = await currentClubAuth(request, env);
  if (!auth) return unauthorized();
  const deleted = await deleteRunForClub(env.DB, auth.club.id, runId);
  if (!deleted) return Response.json({ error: "run not found" }, { status: 404 });
  return new Response(null, { status: 204 });
}
