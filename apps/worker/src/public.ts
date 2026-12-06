// Public discovery API (ticket #6): read-only, no login required.
// GET /api/clubs lists every Run Club of the current Edition, GET /api/runs
// lists its upcoming Runs (with club name, never the QR token), and
// GET /api/runs/:id is the run detail. Runners are never publicly visible.

import { berlinDate, editionStatus, type EditionStatus } from "@rundex/domain";
import {
  getClubsForEdition,
  getCurrentEdition,
  getPublicRunById,
  getUpcomingRunsForEdition,
  type Edition,
} from "@rundex/db";

export interface PublicEnv {
  DB: D1Database;
}

/** Edition payload including its lifecycle status (ticket #9). */
export interface PublicEdition extends Edition {
  status: EditionStatus;
}

function withStatus(edition: Edition, now: Date): PublicEdition {
  return { ...edition, status: editionStatus(edition, now) };
}

export async function handleListClubs(_request: Request, env: PublicEnv): Promise<Response> {
  const now = new Date();
  const edition = await getCurrentEdition(env.DB, berlinDate(now));
  if (!edition) return Response.json({ edition: null, clubs: [] });
  // The club list is visible in every lifecycle state, including "upcoming".
  const clubs = await getClubsForEdition(env.DB, edition.id);
  return Response.json({ edition: withStatus(edition, now), clubs });
}

export async function handleListRuns(_request: Request, env: PublicEnv): Promise<Response> {
  const now = new Date();
  const edition = await getCurrentEdition(env.DB, berlinDate(now));
  if (!edition) return Response.json({ edition: null, runs: [] });
  const runs = await getUpcomingRunsForEdition(env.DB, edition.id, now.toISOString());
  return Response.json({ edition: withStatus(edition, now), runs });
}

export async function handleGetRun(_request: Request, env: PublicEnv, runId: string): Promise<Response> {
  const edition = await getCurrentEdition(env.DB, berlinDate(new Date()));
  if (!edition) return Response.json({ error: "run not found" }, { status: 404 });
  const run = await getPublicRunById(env.DB, edition.id, runId);
  if (!run) return Response.json({ error: "run not found" }, { status: 404 });
  return Response.json(run);
}
