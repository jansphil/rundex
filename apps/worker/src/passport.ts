// Runner-facing Passport API (spec issue #18, ADR-0002): the JSON endpoints
// behind the runner app's Passport home, Camera scan flow, Runs tab and club
// detail pages.
//
//   POST /api/scan        { code } -> "stamped" | "already-collected" | "not-live" | "invalid"
//   GET  /api/passport    -> edition + stamp count + logo-only club grid state
//   GET  /api/clubs/:id   -> club detail + upcoming runs + stamp record (if stamped)
//
// The Passport locks read-only when the Edition ends (passportReadOnly): scans
// become "not-live" and the passport payload carries locked: true.

import {
  berlinDate,
  berlinDateOfIso,
  editionStatus,
  passportReadOnly,
  runWindowStatus,
  scanOutcome,
  stampImpression,
  stampMessageForCount,
  type EditionStatus,
  type StampImpression,
} from "@rundex/domain";
import {
  getClubsForEdition,
  getCurrentEdition,
  getEditionById,
  getRunById,
  getRunByQrToken,
  getRunClubById,
  getStampForRunnerClubEdition,
  getStampsForRunner,
  getUpcomingRunsForClub,
  type Edition,
  type PublicRun,
  type Run,
  type RunClub,
} from "@rundex/db";
import { currentRunner, SCAN_TOKEN_RE, type AuthEnv } from "./auth";
import { insertStampOnce } from "./stampAward";

export interface PassportEnv extends AuthEnv {}

interface EditionPayload extends Edition {
  status: EditionStatus;
}

function editionPayload(edition: Edition, now: Date): EditionPayload {
  return { ...edition, status: editionStatus(edition, now) };
}

function clubSummary(club: RunClub) {
  return { id: club.id, name: club.name, logoUrl: club.logoUrl };
}

function runPayload(run: Run) {
  return {
    id: run.id,
    title: run.title,
    // Derived from the start instant (Europe/Berlin), never stored separately.
    date: berlinDateOfIso(run.startTime),
    description: run.description,
    startTime: run.startTime,
    endTime: run.endTime,
    meetingPointLabel: run.meetingPointLabel,
    meetingPointAddress: run.meetingPointAddress,
  };
}

// --- POST /api/scan ---------------------------------------------------------

export interface ScanApiBody {
  result: "stamped" | "already-collected" | "not-live" | "invalid";
  stamp?: { id: string; clubId: string; runId: string; scannedAt: string };
  club?: { id: string; name: string; logoUrl: string | null };
  impression?: StampImpression;
  stampUrl?: string;
  run?: ReturnType<typeof runPayload>;
  /** Motivational message from the fixed pool (index = stamp count); only on "stamped". */
  message?: string;
  collected?: number;
  total?: number;
}

/**
 * POST /api/scan — the in-app scan flow of the Camera tab. The scanned code
 * is the run's QR token; the outcome is decided by the pure scanOutcome rule.
 * On "stamped" the stamp is inserted (UNIQUE runner+club+edition is the
 * backstop) and the next message of the fixed pool is returned.
 */
export async function handleApiScan(request: Request, env: PassportEnv): Promise<Response> {
  const runner = await currentRunner(request, env);
  if (!runner) {
    return Response.json({ error: "not_authenticated", message: "Log in with a magic link first." }, { status: 401 });
  }

  let code: unknown;
  try {
    code = (await request.json() as { code?: unknown }).code;
  } catch {
    return Response.json({ error: "bad_request", message: "Expected JSON body { code }." }, { status: 400 });
  }
  if (typeof code !== "string" || !SCAN_TOKEN_RE.test(code)) {
    return Response.json({ result: "invalid" satisfies ScanApiBody["result"] } satisfies ScanApiBody);
  }

  const now = new Date();
  const run = await getRunByQrToken(env.DB, code);
  const club = run ? await getRunClubById(env.DB, run.clubId) : null;
  const edition = club ? await getEditionById(env.DB, club.editionId) : null;

  const status: EditionStatus = edition ? editionStatus(edition, now) : "ended";
  const existing = club ? await getStampForRunnerClubEdition(env.DB, runner.id, club.id, club.editionId) : null;

  const outcome = scanOutcome({
    codeKnown: run !== null && club !== null,
    editionStatus: status,
    windowStatus: run ? runWindowStatus(run, now) : null,
    alreadyStamped: existing !== null,
  });

  if (outcome === "invalid") {
    return Response.json({ result: outcome } satisfies ScanApiBody);
  }
  if (outcome === "not-live") {
    return Response.json({
      result: outcome,
      club: club ? clubSummary(club) : undefined,
      run: run ? runPayload(run) : undefined,
    } satisfies ScanApiBody);
  }
  if (outcome === "already-collected" && club && run) {
    return Response.json({
      result: outcome,
      club: clubSummary(club),
      run: runPayload(run),
    } satisfies ScanApiBody);
  }

  // outcome === "stamped"
  const clubId = club!.id;
  const editionId = club!.editionId;
  const stampId = crypto.randomUUID();
  const scannedAt = now.toISOString();
  // The UNIQUE (runner_id, club_id, edition_id) constraint is the backstop for
  // racing scans; a duplicate insert is reported as already-collected.
  const awarded = await insertStampOnce(env.DB, {
    id: stampId,
    runnerId: runner.id,
    clubId,
    editionId,
    runId: run!.id,
    scannedAt,
  });
  if (awarded === "duplicate") {
    return Response.json({
      result: "already-collected",
      club: clubSummary(club!),
      run: runPayload(run!),
    } satisfies ScanApiBody);
  }

  const stamps = await getStampsForRunner(env.DB, runner.id, editionId);
  const clubs = await getClubsForEdition(env.DB, editionId);
  return Response.json({
    result: "stamped",
    stamp: { id: stampId, clubId, runId: run!.id, scannedAt },
    club: clubSummary(club!),
    impression: stampImpression(club!.name, runner.id),
    stampUrl: club!.stampUrl ?? undefined,
    run: runPayload(run!),
    message: stampMessageForCount(stamps.length),
    collected: stamps.length,
    total: clubs.length,
  } satisfies ScanApiBody);
}

// --- GET /api/passport ------------------------------------------------------

export interface PassportClub {
  id: string;
  logoUrl: string | null;
  stampUrl?: string;
  stamped: boolean;
  impression: StampImpression;
}

export interface PassportBody {
  edition: EditionPayload | null;
  /** Logo-only grid state: clubs in alphabetical order, no names (tap to identify). */
  clubs: PassportClub[];
  collected: number;
  total: number;
  /** Read-only once the Edition has ended (ADR-0002). */
  locked: boolean;
}

/**
 * GET /api/passport — the runner's home screen state: the current Edition
 * with its lifecycle status, every Run Club of the Edition as a logo with a
 * stamped flag (alphabetical order, no club names on the grid), the stamp
 * count, and whether the Passport is locked.
 */
export async function handlePassport(request: Request, env: PassportEnv): Promise<Response> {
  const runner = await currentRunner(request, env);
  if (!runner) {
    return Response.json({ error: "not_authenticated", message: "Log in with a magic link first." }, { status: 401 });
  }
  const now = new Date();
  const edition = await getCurrentEdition(env.DB, berlinDate(now));
  if (!edition) {
    return Response.json({ edition: null, clubs: [], collected: 0, total: 0, locked: false } satisfies PassportBody);
  }

  const clubs = await getClubsForEdition(env.DB, edition.id);
  const stamps = await getStampsForRunner(env.DB, runner.id, edition.id);
  const stampedClubIds = new Set(stamps.map((s) => s.clubId));

  const body: PassportBody = {
    edition: editionPayload(edition, now),
    clubs: clubs.map((club) => ({
      id: club.id,
      logoUrl: club.logoUrl,
      stampUrl: club.stampUrl ?? undefined,
      stamped: stampedClubIds.has(club.id),
      // Demo collection can reveal this impression without persisting it locally.
      impression: stampImpression(club.name, runner.id),
    })),
    collected: stampedClubIds.size,
    total: clubs.length,
    locked: passportReadOnly(editionStatus(edition, now)),
  };
  return Response.json(body);
}

// --- GET /api/clubs/:id -----------------------------------------------------

export interface StampRecord {
  clubId: string;
  scannedAt: string;
  runId: string;
  runTitle: string | null;
  runDate: string | null;
  meetingPointLabel: string | null;
  meetingPointAddress: string | null;
  impression: StampImpression;
}

export interface ClubDetailBody {
  club: {
    id: string;
    name: string;
    description: string;
    /** German translation of the description, omitted when unset (critique F16). */
    descriptionDe?: string;
    logoUrl: string | null;
    stampUrl?: string;
    /** Social Links (GLOSSARY.md): omitted when not set. */
    websiteUrl?: string;
    stravaUrl?: string;
    instagramUrl?: string;
  };
  edition: EditionPayload | null;
  runs: PublicRun[];
  /** The caller's stamp for this club in this edition, null when unstamped or logged out. */
  stamp: StampRecord | null;
}

/**
 * GET /api/clubs/:id — a Run Club's detail page: logo, name, description,
 * social links (when set) and upcoming runs (with meeting points), plus the
 * caller's stamp record (date collected, run, meeting point) when the club is
 * already stamped.
 */
export async function handleClubDetail(request: Request, env: PassportEnv, clubId: string): Promise<Response> {
  const club = await getRunClubById(env.DB, clubId);
  if (!club) return Response.json({ error: "club not found" }, { status: 404 });

  const now = new Date();
  const edition = await getEditionById(env.DB, club.editionId);
  const runs = await getUpcomingRunsForClub(env.DB, club.id, now.toISOString());

  const runner = await currentRunner(request, env);
  let stamp: StampRecord | null = null;
  if (runner) {
    const existing = await getStampForRunnerClubEdition(env.DB, runner.id, club.id, club.editionId);
    if (existing) {
      const run = await getRunById(env.DB, existing.runId);
      stamp = {
        clubId: club.id,
        scannedAt: existing.scannedAt,
        runId: existing.runId,
        runTitle: run?.title ?? null,
        runDate: run ? berlinDateOfIso(run.startTime) : null,
        meetingPointLabel: run?.meetingPointLabel ?? null,
        meetingPointAddress: run?.meetingPointAddress ?? null,
        impression: stampImpression(club.name, runner.id),
      };
    }
  }

  const body: ClubDetailBody = {
    club: {
      id: club.id,
      name: club.name,
      description: club.description,
      descriptionDe: club.descriptionDe || undefined,
      logoUrl: club.logoUrl,
      stampUrl: club.stampUrl ?? undefined,
      websiteUrl: club.websiteUrl ?? undefined,
      stravaUrl: club.stravaUrl ?? undefined,
      instagramUrl: club.instagramUrl ?? undefined,
    },
    edition: edition ? editionPayload(edition, now) : null,
    runs,
    stamp,
  };
  return Response.json(body);
}
