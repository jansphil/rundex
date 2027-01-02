// D1 queries for rundex. Tables follow the migration and GLOSSARY.md:
// editions, run_clubs, runs, runners, sessions, stamps.

import { berlinDateOfIso } from "@rundex/domain";

export interface EditionInput {
  id: string;
  city: string;
  startDate: string;
  endDate: string;
}

export interface RunClubInput {
  id: string;
  editionId: string;
  name: string;
  description?: string;
  /** German translation of the description (critique F16). */
  descriptionDe?: string;
  logoUrl?: string | null;
  stampUrl?: string | null;
  websiteUrl?: string | null;
  stravaUrl?: string | null;
  instagramUrl?: string | null;
  username: string;
  passwordHash: string;
}

export interface RunnerInput {
  id: string;
  email: string;
  displayName?: string | null;
  /** Firebase Auth uid, backfilled on first verified sign-in (spec #67). */
  firebaseUid?: string | null;
}

export interface RunClub {
  id: string;
  editionId: string;
  name: string;
  description: string;
  /** German translation of the description, "" when unset (critique F16). */
  descriptionDe: string;
  logoUrl: string | null;
  stampUrl: string | null;
  /** Social Links (GLOSSARY.md): full external URLs, shown on the club detail page only when set. */
  websiteUrl: string | null;
  stravaUrl: string | null;
  instagramUrl: string | null;
  username: string;
  passwordHash: string;
}

export interface RunClubSession {
  id: string;
  clubId: string;
  createdAt: string;
  expiresAt: string;
}

export interface Run {
  id: string;
  clubId: string;
  title: string;
  /** Short free-text description (<= 200 chars), shown on run detail views. */
  description: string | null;
  /** ISO datetime with Europe/Berlin offset — the run's window start. */
  startTime: string;
  /** ISO datetime with Europe/Berlin offset — the run's window end. */
  endTime: string;
  /** Human-readable meeting point label (e.g. "Rheinufer, Burgplatz"). */
  meetingPointLabel: string | null;
  /** Concrete address for map links (e.g. "Burgplatz, 40213 Duesseldorf"). */
  meetingPointAddress: string | null;
  distance: string | null;
  pace: string | null;
  qrToken: string;
}

export interface RunInput {
  id: string;
  clubId: string;
  title: string;
  description?: string | null;
  startTime: string;
  endTime: string;
  meetingPointLabel?: string | null;
  meetingPointAddress?: string | null;
  distance?: string | null;
  pace?: string | null;
  qrToken: string;
}

export interface StampInput {
  id: string;
  runnerId: string;
  clubId: string;
  editionId: string;
  runId: string;
  scannedAt: string;
}

export interface Stamp {
  id: string;
  runnerId: string;
  clubId: string;
  editionId: string;
  runId: string;
  scannedAt: string;
}

/**
 * Inserts an Edition. Idempotent (OR IGNORE): the current Edition is seeded by
 * migration 0004, so seeding the same row again (dev seed script, tests) is a
 * no-op instead of a UNIQUE constraint error.
 */
export async function insertEdition(db: D1Database, edition: EditionInput): Promise<void> {
  await db
    .prepare("INSERT OR IGNORE INTO editions (id, city, start_date, end_date) VALUES (?, ?, ?, ?)")
    .bind(edition.id, edition.city, edition.startDate, edition.endDate)
    .run();
}

export async function insertRunClub(db: D1Database, club: RunClubInput): Promise<void> {
  await db
    .prepare(
      "INSERT INTO run_clubs (id, edition_id, name, description, description_de, logo_url, stamp_url, website_url, strava_url, instagram_url, username, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(
      club.id,
      club.editionId,
      club.name,
      club.description ?? "",
      club.descriptionDe ?? "",
      club.logoUrl ?? null,
      club.stampUrl ?? null,
      club.websiteUrl ?? null,
      club.stravaUrl ?? null,
      club.instagramUrl ?? null,
      club.username,
      club.passwordHash
    )
    .run();
}

export async function insertRunner(db: D1Database, runner: RunnerInput): Promise<void> {
  await db
    .prepare("INSERT INTO runners (id, email, display_name, firebase_uid) VALUES (?, ?, ?, ?)")
    .bind(runner.id, runner.email, runner.displayName ?? null, runner.firebaseUid ?? null)
    .run();
}

export async function insertRun(db: D1Database, run: RunInput): Promise<void> {
  await db
    .prepare(
      "INSERT INTO runs (id, club_id, title, description, start_time, end_time, meeting_point_label, meeting_point_address, distance, pace, qr_token) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(run.id, run.clubId, run.title, run.description ?? null, run.startTime, run.endTime, run.meetingPointLabel ?? null, run.meetingPointAddress ?? null, run.distance ?? null, run.pace ?? null, run.qrToken)
    .run();
}

/**
 * Awards a Stamp. The UNIQUE (runner_id, club_id, edition_id) constraint
 * enforces one stamp per runner per club per edition — a duplicate insert
 * rejects.
 */
export async function insertStamp(db: D1Database, stamp: StampInput): Promise<void> {
  await db
    .prepare(
      "INSERT INTO stamps (id, runner_id, club_id, edition_id, run_id, scanned_at) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .bind(stamp.id, stamp.runnerId, stamp.clubId, stamp.editionId, stamp.runId, stamp.scannedAt)
    .run();
}

interface RunClubRow {
  id: string;
  edition_id: string;
  name: string;
  description: string;
  description_de: string;
  logo_url: string | null;
  stamp_url: string | null;
  website_url: string | null;
  strava_url: string | null;
  instagram_url: string | null;
  username: string;
  password_hash: string;
}

function runClubFromRow(row: RunClubRow): RunClub {
  return {
    id: row.id,
    editionId: row.edition_id,
    name: row.name,
    description: row.description,
    descriptionDe: row.description_de,
    logoUrl: row.logo_url,
    stampUrl: row.stamp_url,
    websiteUrl: row.website_url,
    stravaUrl: row.strava_url,
    instagramUrl: row.instagram_url,
    username: row.username,
    passwordHash: row.password_hash,
  };
}

/** Column list shared by every Run Club lookup (single source for runClubFromRow). */
const RUN_CLUB_SELECT =
  "SELECT id, edition_id, name, description, description_de, logo_url, stamp_url, website_url, strava_url, instagram_url, username, password_hash FROM run_clubs";

interface RunRow {
  id: string;
  club_id: string;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string;
  meeting_point_label: string | null;
  meeting_point_address: string | null;
  distance: string | null;
  pace: string | null;
  qr_token: string;
}

function runFromRow(row: RunRow): Run {
  return {
    id: row.id,
    clubId: row.club_id,
    title: row.title,
    description: row.description,
    startTime: row.start_time,
    endTime: row.end_time,
    meetingPointLabel: row.meeting_point_label,
    meetingPointAddress: row.meeting_point_address,
    distance: row.distance,
    pace: row.pace,
    qrToken: row.qr_token,
  };
}

/** Column list shared by every Run lookup (single source for runFromRow). */
const RUN_SELECT =
  "SELECT id, club_id, title, description, start_time, end_time, meeting_point_label, meeting_point_address, distance, pace, qr_token FROM runs";

/**
 * Looks up a Run by its QR scan token. The token is the whole point of the
 * /scan/<token> URL, so it is UNIQUE and this lookup is a primary path.
 */
export async function getRunByQrToken(db: D1Database, qrToken: string): Promise<Run | null> {
  const row = await db.prepare(`${RUN_SELECT} WHERE qr_token = ?`).bind(qrToken).first<RunRow>();
  return row ? runFromRow(row) : null;
}

/** Looks up a Run by id (e.g. the originating run of a Stamp). */
export async function getRunById(db: D1Database, id: string): Promise<Run | null> {
  const row = await db.prepare(`${RUN_SELECT} WHERE id = ?`).bind(id).first<RunRow>();
  return row ? runFromRow(row) : null;
}

/** Looks up a Run Club by id (a run's club, needed when awarding a stamp). */
export async function getRunClubById(db: D1Database, id: string): Promise<RunClub | null> {
  const row = await db.prepare(`${RUN_CLUB_SELECT} WHERE id = ?`).bind(id).first<RunClubRow>();
  return row ? runClubFromRow(row) : null;
}

/**
 * The runner's Stamp for a club in an edition, if already collected — the
 * idempotency check before awarding (the UNIQUE constraint is the backstop).
 */
export async function getStampForRunnerClubEdition(
  db: D1Database,
  runnerId: string,
  clubId: string,
  editionId: string
): Promise<Stamp | null> {
  const row = await db
    .prepare(
      "SELECT id, runner_id, club_id, edition_id, run_id, scanned_at FROM stamps WHERE runner_id = ? AND club_id = ? AND edition_id = ?"
    )
    .bind(runnerId, clubId, editionId)
    .first<{
      id: string;
      runner_id: string;
      club_id: string;
      edition_id: string;
      run_id: string;
      scanned_at: string;
    }>();
  return row
    ? {
        id: row.id,
        runnerId: row.runner_id,
        clubId: row.club_id,
        editionId: row.edition_id,
        runId: row.run_id,
        scannedAt: row.scanned_at,
      }
    : null;
}

/** Looks up a Run Club by its shared login username (for club login). */
export async function getRunClubByUsername(db: D1Database, username: string): Promise<RunClub | null> {
  const row = await db.prepare(`${RUN_CLUB_SELECT} WHERE username = ?`).bind(username).first<RunClubRow>();
  return row ? runClubFromRow(row) : null;
}

export async function insertClubSession(db: D1Database, session: RunClubSession): Promise<void> {
  await db
    .prepare("INSERT INTO club_sessions (id, club_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(session.id, session.clubId, session.createdAt, session.expiresAt)
    .run();
}

/** Returns the club of a club session by token hash, or null when unknown/expired. */
export async function getClubSession(
  db: D1Database,
  tokenHash: string,
  nowIso: string
): Promise<{ session: RunClubSession; club: RunClub } | null> {
  const row = await db
    .prepare(
      `SELECT s.id AS s_id, s.club_id AS s_club_id, s.created_at AS s_created_at, s.expires_at AS s_expires_at,
              c.id, c.edition_id, c.name, c.description, c.logo_url, c.stamp_url, c.website_url, c.strava_url, c.instagram_url, c.username, c.password_hash
         FROM club_sessions s JOIN run_clubs c ON c.id = s.club_id
        WHERE s.id = ? AND s.expires_at > ?`
    )
    .bind(tokenHash, nowIso)
    .first<RunClubRow & {
      s_id: string;
      s_club_id: string;
      s_created_at: string;
      s_expires_at: string;
    }>();
  if (!row) return null;
  return {
    session: { id: row.s_id, clubId: row.s_club_id, createdAt: row.s_created_at, expiresAt: row.s_expires_at },
    club: runClubFromRow(row),
  };
}

export async function deleteClubSession(db: D1Database, tokenHash: string): Promise<void> {
  await db.prepare("DELETE FROM club_sessions WHERE id = ?").bind(tokenHash).run();
}

/** Lists all runs of a Run Club, ordered by start time (ISO datetimes sort chronologically). */
export async function getRunsForClub(db: D1Database, clubId: string): Promise<Run[]> {
  const { results } = await db
    .prepare(`${RUN_SELECT} WHERE club_id = ? ORDER BY start_time`)
    .bind(clubId)
    .all<RunRow>();
  return results.map(runFromRow);
}

/**
 * Fetches a single run scoped to its owning club — a club can only ever
 * see its own runs; another club's run id yields null (indistinguishable
 * from a nonexistent run).
 */
export async function getRunForClub(db: D1Database, clubId: string, runId: string): Promise<Run | null> {
  const row = await db
    .prepare(`${RUN_SELECT} WHERE id = ? AND club_id = ?`)
    .bind(runId, clubId)
    .first<RunRow>();
  return row ? runFromRow(row) : null;
}

export interface RunPatch {
  title: string;
  description?: string | null;
  startTime: string;
  endTime: string;
  meetingPointLabel?: string | null;
  meetingPointAddress?: string | null;
  distance?: string | null;
  pace?: string | null;
}

/** Updates a run scoped to its owning club. The QR token never changes. */
export async function updateRunForClub(
  db: D1Database,
  clubId: string,
  runId: string,
  patch: RunPatch
): Promise<void> {
  await db
    .prepare(
      "UPDATE runs SET title = ?, description = ?, start_time = ?, end_time = ?, meeting_point_label = ?, meeting_point_address = ?, distance = ?, pace = ? WHERE id = ? AND club_id = ?"
    )
    .bind(patch.title, patch.description ?? null, patch.startTime, patch.endTime, patch.meetingPointLabel ?? null, patch.meetingPointAddress ?? null, patch.distance ?? null, patch.pace ?? null, runId, clubId)
    .run();
}

/** Deletes a run scoped to its owning club. Returns false when it was not the club's run. */
export async function deleteRunForClub(db: D1Database, clubId: string, runId: string): Promise<boolean> {
  const result = await db
    .prepare("DELETE FROM runs WHERE id = ? AND club_id = ?")
    .bind(runId, clubId)
    .run();
  return (result.meta.changes ?? 0) > 0;
}

// --- Public discovery (ticket #6): current Edition, its Run Clubs, upcoming Runs ---

export interface Edition {
  id: string;
  city: string;
  startDate: string;
  endDate: string;
}

/** Looks up an Edition by id (e.g. a run club's edition, for the lifecycle gate). */
export async function getEditionById(db: D1Database, id: string): Promise<Edition | null> {
  const row = await db
    .prepare("SELECT id, city, start_date, end_date FROM editions WHERE id = ?")
    .bind(id)
    .first<{ id: string; city: string; start_date: string; end_date: string }>();
  return row ? { id: row.id, city: row.city, startDate: row.start_date, endDate: row.end_date } : null;
}

/**
 * The current Edition: the one containing `todayBerlin` (YYYY-MM-DD in
 * Europe/Berlin), else the earliest upcoming one, else the latest ended one.
 */
export async function getCurrentEdition(db: D1Database, todayBerlin: string): Promise<Edition | null> {
  const row = await db
    .prepare("SELECT id, city, start_date, end_date FROM editions WHERE start_date <= ? AND end_date >= ? ORDER BY start_date DESC LIMIT 1")
    .bind(todayBerlin, todayBerlin)
    .first<{ id: string; city: string; start_date: string; end_date: string }>();
  if (row) return { id: row.id, city: row.city, startDate: row.start_date, endDate: row.end_date };
  const upcoming = await db
    .prepare("SELECT id, city, start_date, end_date FROM editions WHERE start_date > ? ORDER BY start_date ASC LIMIT 1")
    .bind(todayBerlin)
    .first<{ id: string; city: string; start_date: string; end_date: string }>();
  if (upcoming) return { id: upcoming.id, city: upcoming.city, startDate: upcoming.start_date, endDate: upcoming.end_date };
  const ended = await db
    .prepare("SELECT id, city, start_date, end_date FROM editions ORDER BY end_date DESC LIMIT 1")
    .first<{ id: string; city: string; start_date: string; end_date: string }>();
  return ended ? { id: ended.id, city: ended.city, startDate: ended.start_date, endDate: ended.end_date } : null;
}

/** Public shape of a Run Club — never includes login credentials. */
export interface PublicRunClub {
  id: string;
  name: string;
  description: string;
  /** German translation of the description, when set (critique F16). */
  descriptionDe?: string;
  logoUrl: string | null;
}

/** Lists all Run Clubs of an Edition, ordered by name. */
export async function getClubsForEdition(db: D1Database, editionId: string): Promise<(PublicRunClub & { stampUrl: string | null })[]> {
  const { results } = await db
    .prepare("SELECT id, name, description, description_de, logo_url, stamp_url FROM run_clubs WHERE edition_id = ? ORDER BY name")
    .bind(editionId)
    .all<{ id: string; name: string; description: string; description_de: string; logo_url: string | null; stamp_url: string | null }>();
  return results.map((row) => ({
    id: row.id, name: row.name, description: row.description, descriptionDe: row.description_de, logoUrl: row.logo_url, stampUrl: row.stamp_url,
  }));
}

/** Public shape of a Run — includes the club name, never the QR token. */
export interface PublicRun {
  id: string;
  title: string;
  /** Calendar date in Europe/Berlin, derived from startTime (never stored). */
  date: string;
  description: string | null;
  startTime: string;
  endTime: string;
  meetingPointLabel: string | null;
  meetingPointAddress: string | null;
  distance: string | null;
  pace: string | null;
  clubId: string;
  clubName: string;
}

interface PublicRunRow {
  id: string;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string;
  meeting_point_label: string | null;
  meeting_point_address: string | null;
  distance: string | null;
  pace: string | null;
  club_id: string;
  club_name: string;
}

function publicRunFromRow(row: PublicRunRow): PublicRun {
  return {
    id: row.id,
    title: row.title,
    date: berlinDateOfIso(row.start_time),
    description: row.description,
    startTime: row.start_time,
    endTime: row.end_time,
    meetingPointLabel: row.meeting_point_label,
    meetingPointAddress: row.meeting_point_address,
    distance: row.distance,
    pace: row.pace,
    clubId: row.club_id,
    clubName: row.club_name,
  };
}

const PUBLIC_RUN_SELECT = `SELECT r.id, r.title, r.description, r.start_time, r.end_time, r.meeting_point_label,
       r.meeting_point_address, r.distance, r.pace, r.club_id, c.name AS club_name
  FROM runs r JOIN run_clubs c ON c.id = r.club_id`;

/**
 * Upcoming Runs of an Edition (window not yet over at `nowIso`), ordered by
 * start time. julianday() compares the offset-aware ISO datetimes correctly
 * across DST.
 */
export async function getUpcomingRunsForEdition(db: D1Database, editionId: string, nowIso: string): Promise<PublicRun[]> {
  const { results } = await db
    .prepare(
      `${PUBLIC_RUN_SELECT} WHERE c.edition_id = ? AND julianday(r.end_time) > julianday(?) ORDER BY r.start_time`
    )
    .bind(editionId, nowIso)
    .all<PublicRunRow>();
  return results.map(publicRunFromRow);
}

/**
 * Upcoming Runs of a single Run Club (window not yet over at `nowIso`),
 * ordered by start time — the club detail page's planning list.
 */
export async function getUpcomingRunsForClub(db: D1Database, clubId: string, nowIso: string): Promise<PublicRun[]> {
  const { results } = await db
    .prepare(
      `${PUBLIC_RUN_SELECT} WHERE r.club_id = ? AND julianday(r.end_time) > julianday(?) ORDER BY r.start_time`
    )
    .bind(clubId, nowIso)
    .all<PublicRunRow>();
  return results.map(publicRunFromRow);
}

/** A single public Run of an Edition by id, or null when unknown / other edition. */
export async function getPublicRunById(db: D1Database, editionId: string, runId: string): Promise<PublicRun | null> {
  const row = await db
    .prepare(`${PUBLIC_RUN_SELECT} WHERE r.id = ? AND c.edition_id = ?`)
    .bind(runId, editionId)
    .first<PublicRunRow>();
  return row ? publicRunFromRow(row) : null;
}

export async function getStampsForRunner(db: D1Database, runnerId: string, editionId: string): Promise<Stamp[]> {
  const { results } = await db
    .prepare(
      "SELECT id, runner_id, club_id, edition_id, run_id, scanned_at FROM stamps WHERE runner_id = ? AND edition_id = ? ORDER BY scanned_at"
    )
    .bind(runnerId, editionId)
    .all<{
      id: string;
      runner_id: string;
      club_id: string;
      edition_id: string;
      run_id: string;
      scanned_at: string;
    }>();
  return results.map((row) => ({
    id: row.id,
    runnerId: row.runner_id,
    clubId: row.club_id,
    editionId: row.edition_id,
    runId: row.run_id,
    scannedAt: row.scanned_at,
  }));
}

// --- Runner checklist completion (ticket #7) ---

export interface CompletedEditionInput {
  id: string;
  runnerId: string;
  editionId: string;
  /** ISO datetime the last stamp was collected. */
  completedAt: string;
}

/**
 * Records that a Runner completed an Edition (all clubs stamped). Idempotent
 * per (runner, edition): the UNIQUE constraint makes a racing record a no-op,
 * so this returns true only when the row was newly inserted.
 */
export async function recordEditionCompletion(db: D1Database, completion: CompletedEditionInput): Promise<boolean> {
  // INSERT OR IGNORE makes the UNIQUE (runner_id, edition_id) backstop a no-op
  // on a race; whether THIS call created the row is told by reading the stored
  // id back (D1's meta.changes is not reliable for ignored inserts).
  await db
    .prepare("INSERT OR IGNORE INTO completed_editions (id, runner_id, edition_id, completed_at) VALUES (?, ?, ?, ?)")
    .bind(completion.id, completion.runnerId, completion.editionId, completion.completedAt)
    .run();
  const row = await db
    .prepare("SELECT id FROM completed_editions WHERE runner_id = ? AND edition_id = ?")
    .bind(completion.runnerId, completion.editionId)
    .first<{ id: string }>();
  return row?.id === completion.id;
}

/** The completion record of a Runner for an Edition, or null when not completed. */
export async function getEditionCompletion(
  db: D1Database,
  runnerId: string,
  editionId: string
): Promise<CompletedEditionInput | null> {
  const row = await db
    .prepare("SELECT id, runner_id, edition_id, completed_at FROM completed_editions WHERE runner_id = ? AND edition_id = ?")
    .bind(runnerId, editionId)
    .first<{ id: string; runner_id: string; edition_id: string; completed_at: string }>();
  return row
    ? { id: row.id, runnerId: row.runner_id, editionId: row.edition_id, completedAt: row.completed_at }
    : null;
}

// --- Runner auth (spec #67): Firebase uid mapping, sessions, profile ---

export interface Runner {
  id: string;
  email: string;
  displayName: string | null;
  /** Firebase Auth uid, null until the first verified sign-in backfills it. */
  firebaseUid: string | null;
}

interface RunnerRow {
  id: string;
  email: string;
  display_name: string | null;
  firebase_uid: string | null;
}

function runnerFromRow(row: RunnerRow): Runner {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    firebaseUid: row.firebase_uid,
  };
}

/** Column list shared by every Runner lookup (single source for runnerFromRow). */
const RUNNER_SELECT = "SELECT id, email, display_name, firebase_uid FROM runners";

export async function getRunnerByEmail(db: D1Database, email: string): Promise<Runner | null> {
  const row = await db.prepare(`${RUNNER_SELECT} WHERE email = ?`).bind(email).first<RunnerRow>();
  return row ? runnerFromRow(row) : null;
}

export async function getRunnerById(db: D1Database, id: string): Promise<Runner | null> {
  const row = await db.prepare(`${RUNNER_SELECT} WHERE id = ?`).bind(id).first<RunnerRow>();
  return row ? runnerFromRow(row) : null;
}

/**
 * Looks up a Runner by Firebase Auth uid — the first resolution step of the
 * Runner mapping rule (spec #67): a known uid always lands on the same Runner.
 */
export async function getRunnerByFirebaseUid(db: D1Database, firebaseUid: string): Promise<Runner | null> {
  const row = await db.prepare(`${RUNNER_SELECT} WHERE firebase_uid = ?`).bind(firebaseUid).first<RunnerRow>();
  return row ? runnerFromRow(row) : null;
}

export async function updateRunnerDisplayName(db: D1Database, runnerId: string, displayName: string): Promise<void> {
  await db
    .prepare("UPDATE runners SET display_name = ? WHERE id = ?")
    .bind(displayName, runnerId)
    .run();
}

/**
 * Backfills a Runner's Firebase Auth uid when a verified-email sign-in links
 * to the existing Runner (spec #67 mapping rule). Set-when-absent: the
 * `firebase_uid IS NULL` guard makes the update a no-op when the Runner
 * already has a uid — a backfill never overwrites an existing one (review
 * fix, spec #67). The UNIQUE index on firebase_uid still rejects a uid that
 * already belongs to another Runner.
 */
export async function updateRunnerFirebaseUid(db: D1Database, runnerId: string, firebaseUid: string): Promise<void> {
  await db
    .prepare("UPDATE runners SET firebase_uid = ? WHERE id = ? AND firebase_uid IS NULL")
    .bind(firebaseUid, runnerId)
    .run();
}

export interface SessionInput {
  /** SHA-256 hash of the opaque session token (the raw token is only in the cookie). */
  id: string;
  runnerId: string;
  createdAt: string;
  expiresAt: string;
}

export interface Session extends SessionInput {}

export async function createSession(db: D1Database, session: SessionInput): Promise<void> {
  await db
    .prepare("INSERT INTO sessions (id, runner_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(session.id, session.runnerId, session.createdAt, session.expiresAt)
    .run();
}

/** Returns the session only if it exists and has not expired (ISO datetime comparison). */
export async function getValidSessionByTokenHash(db: D1Database, tokenHash: string, nowIso: string): Promise<Session | null> {
  const row = await db
    .prepare("SELECT id, runner_id, created_at, expires_at FROM sessions WHERE id = ? AND expires_at > ?")
    .bind(tokenHash, nowIso)
    .first<{ id: string; runner_id: string; created_at: string; expires_at: string }>();
  return row
    ? { id: row.id, runnerId: row.runner_id, createdAt: row.created_at, expiresAt: row.expires_at }
    : null;
}

export async function deleteSession(db: D1Database, tokenHash: string): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE id = ?").bind(tokenHash).run();
}
