// Runner progress checklist (ticket #7): GET /api/me/progress is the private,
// session-scoped view of a runner's checklist — every Run Club of the current
// Edition with a collected/remaining flag, the collected/total counts, and the
// recorded completion state (completed_editions). Only the caller's own stamps
// are ever read and returned; no other runner's progress is visible.
// /api/me (auth.ts) reuses buildRunnerProgress so the two endpoints share one
// payload builder and cannot drift.

import { berlinDate, editionStatus, type EditionStatus } from "@rundex/domain";
import {
  getClubsForEdition,
  getCurrentEdition,
  getEditionCompletion,
  getStampsForRunner,
  type PublicRunClub,
} from "@rundex/db";
import { currentRunner, type AuthEnv } from "./auth";

export interface ProgressClub extends PublicRunClub {
  collected: boolean;
  scannedAt: string | null;
}

export interface ProgressEdition {
  id: string;
  city: string;
  startDate: string;
  endDate: string;
  status: EditionStatus;
}

export interface ProgressBody {
  edition: ProgressEdition | null;
  clubs: ProgressClub[];
  collected: number;
  total: number;
  completed: boolean;
  completedAt: string | null;
}

/**
 * Builds the runner progress payload for a Runner: the current Edition with
 * each of its Run Clubs marked collected (stamp exists) or remaining, the
 * collected/total counts, and the completion flag recorded when the last
 * club was stamped (null edition → empty payload).
 */
export async function buildRunnerProgress(db: D1Database, runnerId: string): Promise<ProgressBody> {
  const now = new Date();
  const edition = await getCurrentEdition(db, berlinDate(now));
  if (!edition) {
    return {
      edition: null,
      clubs: [],
      collected: 0,
      total: 0,
      completed: false,
      completedAt: null,
    };
  }

  const clubs = await getClubsForEdition(db, edition.id);
  const stamps = await getStampsForRunner(db, runnerId, edition.id);
  const completion = await getEditionCompletion(db, runnerId, edition.id);

  const stampByClub = new Map(stamps.map((s) => [s.clubId, s]));
  const progressClubs: ProgressClub[] = clubs.map(({ id, name, description, logoUrl }) => {
    const stamp = stampByClub.get(id);
    return { id, name, description, logoUrl, collected: stamp !== undefined, scannedAt: stamp?.scannedAt ?? null };
  });

  return {
    edition: { ...edition, status: editionStatus(edition, now) },
    clubs: progressClubs,
    collected: progressClubs.filter((c) => c.collected).length,
    total: clubs.length,
    completed: completion !== null,
    completedAt: completion?.completedAt ?? null,
  };
}

/**
 * GET /api/me/progress — 401 when logged out, otherwise the shared runner
 * progress payload for the session's Runner.
 */
export async function handleProgress(request: Request, env: AuthEnv): Promise<Response> {
  const runner = await currentRunner(request, env);
  if (!runner) {
    return Response.json({ error: "not_authenticated", message: "Log in with a magic link first." }, { status: 401 });
  }
  return Response.json(await buildRunnerProgress(env.DB, runner.id));
}
