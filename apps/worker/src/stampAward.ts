// Shared stamp-awarding write path for both scan entry points (GET /scan/<token>
// result screens and POST /api/scan JSON): inserts the Stamp and treats a
// UNIQUE (runner_id, club_id, edition_id) violation as "already collected" —
// the DB constraint is the backstop for racing scans.

import { insertStamp, type StampInput } from "@rundex/db";

export type StampAwardResult = "inserted" | "duplicate";

/** Inserts a Stamp, returning "duplicate" when the runner already holds it. */
export async function insertStampOnce(db: D1Database, stamp: StampInput): Promise<StampAwardResult> {
  try {
    await insertStamp(db, stamp);
    return "inserted";
  } catch (err) {
    if (err instanceof Error && err.message.includes("UNIQUE constraint failed")) return "duplicate";
    throw err;
  }
}
