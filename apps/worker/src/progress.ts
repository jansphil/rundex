// Runner progress checklist (ticket #7): GET /api/me/progress is the private,
// session-scoped view of a runner's checklist — every Run Club of the current
// Edition with a collected/remaining flag, the collected/total counts, and the
// recorded completion state (completed_editions). Only the caller's own stamps
// are ever read and returned; no other runner's progress is visible.

import { berlinDate, editionStatus, type EditionStatus } from "@rundex/domain";
import {
  getClubsForEdition,
  getCurrentEdition,
  getEditionCompletion,
  getStampsForRunner,
  type PublicRunClub,
} from "@rundex/db";
import { currentRunner, type AuthEnv } from "./auth";

export interface ProgressEnv extends AuthEnv {}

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
 * GET /api/me/progress — 401 when logged out, otherwise the current Edition
 * with each of its Run Clubs marked collected (stamp exists) or remaining,
 * plus the completion flag recorded when the last club was stamped.
 */
export async function handleProgress(request: Request, env: ProgressEnv): Promise<Response> {
  const runner = await currentRunner(request, env);
  if (!runner) {
    return Response.json({ error: "not_authenticated", message: "Log in with a magic link first." }, { status: 401 });
  }

  const now = new Date();
  const edition = await getCurrentEdition(env.DB, berlinDate(now));
  if (!edition) {
    return Response.json({
      edition: null,
      clubs: [],
      collected: 0,
      total: 0,
      completed: false,
      completedAt: null,
    } satisfies ProgressBody);
  }

  const clubs = await getClubsForEdition(env.DB, edition.id);
  const stamps = await getStampsForRunner(env.DB, runner.id, edition.id);
  const completion = await getEditionCompletion(env.DB, runner.id, edition.id);

  const stampByClub = new Map(stamps.map((s) => [s.clubId, s]));
  const progressClubs: ProgressClub[] = clubs.map((club) => {
    const stamp = stampByClub.get(club.id);
    return { ...club, collected: stamp !== undefined, scannedAt: stamp?.scannedAt ?? null };
  });

  const body: ProgressBody = {
    edition: { ...edition, status: editionStatus(edition, now) },
    clubs: progressClubs,
    collected: progressClubs.filter((c) => c.collected).length,
    total: clubs.length,
    completed: completion !== null,
    completedAt: completion?.completedAt ?? null,
  };
  return Response.json(body);
}
