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
