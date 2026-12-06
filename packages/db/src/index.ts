// D1 queries for rundex. Tables follow the migration and GLOSSARY.md:
// editions, run_clubs, runs, runners, sessions, stamps.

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
  logoUrl?: string | null;
  username: string;
  passwordHash: string;
}

export interface RunnerInput {
  id: string;
  email: string;
  displayName?: string | null;
}

export interface RunInput {
  id: string;
  clubId: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  meetingPoint?: string | null;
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

export async function insertEdition(db: D1Database, edition: EditionInput): Promise<void> {
  await db
    .prepare("INSERT INTO editions (id, city, start_date, end_date) VALUES (?, ?, ?, ?)")
    .bind(edition.id, edition.city, edition.startDate, edition.endDate)
    .run();
}

export async function insertRunClub(db: D1Database, club: RunClubInput): Promise<void> {
  await db
    .prepare(
      "INSERT INTO run_clubs (id, edition_id, name, description, logo_url, username, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(club.id, club.editionId, club.name, club.description ?? "", club.logoUrl ?? null, club.username, club.passwordHash)
    .run();
}

export async function insertRunner(db: D1Database, runner: RunnerInput): Promise<void> {
  await db
    .prepare("INSERT INTO runners (id, email, display_name) VALUES (?, ?, ?)")
    .bind(runner.id, runner.email, runner.displayName ?? null)
    .run();
}

export async function insertRun(db: D1Database, run: RunInput): Promise<void> {
  await db
    .prepare(
      "INSERT INTO runs (id, club_id, title, date, start_time, end_time, meeting_point, qr_token) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(run.id, run.clubId, run.title, run.date, run.startTime, run.endTime, run.meetingPoint ?? null, run.qrToken)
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

// --- Runner auth (ticket #3): magic links, sessions, profile ---

export interface Runner {
  id: string;
  email: string;
  displayName: string | null;
}

export async function getRunnerByEmail(db: D1Database, email: string): Promise<Runner | null> {
  const row = await db
    .prepare("SELECT id, email, display_name FROM runners WHERE email = ?")
    .bind(email)
    .first<{ id: string; email: string; display_name: string | null }>();
  return row ? { id: row.id, email: row.email, displayName: row.display_name } : null;
}

export async function getRunnerById(db: D1Database, id: string): Promise<Runner | null> {
  const row = await db
    .prepare("SELECT id, email, display_name FROM runners WHERE id = ?")
    .bind(id)
    .first<{ id: string; email: string; display_name: string | null }>();
  return row ? { id: row.id, email: row.email, displayName: row.display_name } : null;
}

export async function updateRunnerDisplayName(db: D1Database, runnerId: string, displayName: string): Promise<void> {
  await db
    .prepare("UPDATE runners SET display_name = ? WHERE id = ?")
    .bind(displayName, runnerId)
    .run();
}

export interface MagicLinkInput {
  id: string;
  tokenHash: string;
  email: string;
  createdAt: string;
  expiresAt: string;
}

export interface MagicLink extends MagicLinkInput {
  usedAt: string | null;
}

export async function createMagicLink(db: D1Database, link: MagicLinkInput): Promise<void> {
  await db
    .prepare("INSERT INTO magic_links (id, token_hash, email, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, ?, NULL)")
    .bind(link.id, link.tokenHash, link.email, link.createdAt, link.expiresAt)
    .run();
}

export async function getMagicLinkByTokenHash(db: D1Database, tokenHash: string): Promise<MagicLink | null> {
  const row = await db
    .prepare("SELECT id, token_hash, email, created_at, expires_at, used_at FROM magic_links WHERE token_hash = ?")
    .bind(tokenHash)
    .first<{ id: string; token_hash: string; email: string; created_at: string; expires_at: string; used_at: string | null }>();
  return row
    ? {
        id: row.id,
        tokenHash: row.token_hash,
        email: row.email,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        usedAt: row.used_at,
      }
    : null;
}

/** Single-use: a redeemed link can never be redeemed again. */
export async function markMagicLinkUsed(db: D1Database, id: string, usedAt: string): Promise<void> {
  await db.prepare("UPDATE magic_links SET used_at = ? WHERE id = ?").bind(usedAt, id).run();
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
