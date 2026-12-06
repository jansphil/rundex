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

export interface RunClub {
  id: string;
  editionId: string;
  name: string;
  description: string;
  logoUrl: string | null;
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
  date: string;
  startTime: string;
  endTime: string;
  meetingPoint: string | null;
  qrToken: string;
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

function runClubFromRow(row: {
  id: string;
  edition_id: string;
  name: string;
  description: string;
  logo_url: string | null;
  username: string;
  password_hash: string;
}): RunClub {
  return {
    id: row.id,
    editionId: row.edition_id,
    name: row.name,
    description: row.description,
    logoUrl: row.logo_url,
    username: row.username,
    passwordHash: row.password_hash,
  };
}

function runFromRow(row: {
  id: string;
  club_id: string;
  title: string;
  date: string;
  start_time: string;
  end_time: string;
  meeting_point: string | null;
  qr_token: string;
}): Run {
  return {
    id: row.id,
    clubId: row.club_id,
    title: row.title,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    meetingPoint: row.meeting_point,
    qrToken: row.qr_token,
  };
}

/**
 * Looks up a Run by its QR scan token. The token is the whole point of the
 * /scan/<token> URL, so it is UNIQUE and this lookup is a primary path.
 */
export async function getRunByQrToken(db: D1Database, qrToken: string): Promise<Run | null> {
  const row = await db
    .prepare(
      "SELECT id, club_id, title, date, start_time, end_time, meeting_point, qr_token FROM runs WHERE qr_token = ?"
    )
    .bind(qrToken)
    .first<{
      id: string;
      club_id: string;
      title: string;
      date: string;
      start_time: string;
      end_time: string;
      meeting_point: string | null;
      qr_token: string;
    }>();
  return row ? runFromRow(row) : null;
}

/** Looks up a Run Club by id (a run's club, needed when awarding a stamp). */
export async function getRunClubById(db: D1Database, id: string): Promise<RunClub | null> {
  const row = await db
    .prepare(
      "SELECT id, edition_id, name, description, logo_url, username, password_hash FROM run_clubs WHERE id = ?"
    )
    .bind(id)
    .first<{
      id: string;
      edition_id: string;
      name: string;
      description: string;
      logo_url: string | null;
      username: string;
      password_hash: string;
    }>();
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
  const row = await db
    .prepare(
      "SELECT id, edition_id, name, description, logo_url, username, password_hash FROM run_clubs WHERE username = ?"
    )
    .bind(username)
    .first<{
      id: string;
      edition_id: string;
      name: string;
      description: string;
      logo_url: string | null;
      username: string;
      password_hash: string;
    }>();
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
              c.id, c.edition_id, c.name, c.description, c.logo_url, c.username, c.password_hash
         FROM club_sessions s JOIN run_clubs c ON c.id = s.club_id
        WHERE s.id = ? AND s.expires_at > ?`
    )
    .bind(tokenHash, nowIso)
    .first<{
      s_id: string;
      s_club_id: string;
      s_created_at: string;
      s_expires_at: string;
      id: string;
      edition_id: string;
      name: string;
      description: string;
      logo_url: string | null;
      username: string;
      password_hash: string;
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

/** Lists all runs of a Run Club, ordered by date and start time. */
export async function getRunsForClub(db: D1Database, clubId: string): Promise<Run[]> {
  const { results } = await db
    .prepare(
      "SELECT id, club_id, title, date, start_time, end_time, meeting_point, qr_token FROM runs WHERE club_id = ? ORDER BY date, start_time"
    )
    .bind(clubId)
    .all<{
      id: string;
      club_id: string;
      title: string;
      date: string;
      start_time: string;
      end_time: string;
      meeting_point: string | null;
      qr_token: string;
    }>();
  return results.map(runFromRow);
}

/**
 * Fetches a single run scoped to its owning club — a club can only ever
 * see its own runs; another club's run id yields null (indistinguishable
 * from a nonexistent run).
 */
export async function getRunForClub(db: D1Database, clubId: string, runId: string): Promise<Run | null> {
  const row = await db
    .prepare(
      "SELECT id, club_id, title, date, start_time, end_time, meeting_point, qr_token FROM runs WHERE id = ? AND club_id = ?"
    )
    .bind(runId, clubId)
    .first<{
      id: string;
      club_id: string;
      title: string;
      date: string;
      start_time: string;
      end_time: string;
      meeting_point: string | null;
      qr_token: string;
    }>();
  return row ? runFromRow(row) : null;
}

export interface RunPatch {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  meetingPoint?: string | null;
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
      "UPDATE runs SET title = ?, date = ?, start_time = ?, end_time = ?, meeting_point = ? WHERE id = ? AND club_id = ?"
    )
    .bind(patch.title, patch.date, patch.startTime, patch.endTime, patch.meetingPoint ?? null, runId, clubId)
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
