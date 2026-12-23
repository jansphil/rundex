// Public discovery API (ticket #6): read-only, no login required.
// GET /api/clubs lists every Run Club of the current Edition, GET /api/runs
// lists its upcoming Runs (with club name, never the QR token), and
// GET /api/runs/:id is the run detail. Runners are never publicly visible.
// Dev aid: on any non-production deployment the run detail also carries the
// QR scan token for a logged-in Runner, so the collect flow can be tested from
// the run page without a camera.

import { berlinDate, editionStatus, type EditionStatus } from "@rundex/domain";
import {
  getClubsForEdition,
  getCurrentEdition,
  getPublicRunById,
  getRunById,
  getUpcomingRunsForEdition,
  type Edition,
} from "@rundex/db";
import { currentRunner, type AuthEnv } from "./auth";

export interface PublicEnv {
  DB: D1Database;
}

/**
 * Non-production deployment: ENVIRONMENT is "development" locally and on the
 * deployed worker (wrangler.toml [vars]), and "production" only where set
 * explicitly (the same signal as the Secure cookie flags). The request Host is
 * client-influenced, so it is never part of the gate.
 */
export function isDev(env: AuthEnv): boolean {
  return env.ENVIRONMENT !== "production";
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
  const clubs = (await getClubsForEdition(env.DB, edition.id)).map(({ id, name, description, descriptionDe, logoUrl, stampUrl }) => ({
    id, name, description, ...(descriptionDe ? { descriptionDe } : {}), logoUrl, ...(stampUrl ? { stampUrl } : {}),
  }));
  return Response.json({ edition: withStatus(edition, now), clubs });
}

export async function handleListRuns(_request: Request, env: PublicEnv): Promise<Response> {
  const now = new Date();
  const edition = await getCurrentEdition(env.DB, berlinDate(now));
  if (!edition) return Response.json({ edition: null, runs: [] });
  const runs = await getUpcomingRunsForEdition(env.DB, edition.id, now.toISOString());
  return Response.json({ edition: withStatus(edition, now), runs });
}

export async function handleGetRun(request: Request, env: AuthEnv, runId: string): Promise<Response> {
  const edition = await getCurrentEdition(env.DB, berlinDate(new Date()));
  if (!edition) return Response.json({ error: "run not found" }, { status: 404 });
  const run = await getPublicRunById(env.DB, edition.id, runId);
  if (!run) return Response.json({ error: "run not found" }, { status: 404 });
  // Testing aid: on non-production deployments a logged-in Runner also gets
  // the run's QR scan token, rendered as a "collect" link on the run page.
  // Never exposed to logged-out visitors or when ENVIRONMENT=production.
  if (isDev(env) && (await currentRunner(request, env))) {
    const internalRun = await getRunById(env.DB, runId);
    if (internalRun) return Response.json({ ...run, qrToken: internalRun.qrToken });
  }
  return Response.json(run);
}
