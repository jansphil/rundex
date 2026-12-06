// Scan-to-stamp core flow (ticket #5): GET /scan/<qr-token> is the URL a phone
// camera opens. The run window (start–end, Europe/Berlin) is enforced
// server-side; a logged-out runner is sent through magic-link login with the
// token preserved and the stamp is applied right after login. Stamping is
// idempotent per (runner, club, edition) — the UNIQUE constraint is the
// backstop. Five distinct result screens: success, unknown, not_started,
// ended, already_collected.

import { editionStatus, isEditionComplete, runWindowStatus, type ScanResult } from "@rundex/domain";
import {
  getClubsForEdition,
  getEditionById,
  getEditionCompletion,
  getRunByQrToken,
  getRunClubById,
  getStampForRunnerClubEdition,
  getStampsForRunner,
  insertStamp,
  recordEditionCompletion,
  type Run,
  type RunClub,
} from "@rundex/db";
import { currentRunner, SCAN_TOKEN_RE, type AuthEnv } from "./auth";

export interface ScanEnv extends AuthEnv {}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

const RESULT_TEXT: Record<ScanResult, { title: string; body: (club: RunClub | null, run: Run | null) => string }> = {
  success: {
    title: "Stamp collected!",
    body: (club, run) =>
      `You collected the stamp of <strong>${escapeHtml(club?.name ?? "this club")}</strong>` +
      (run ? ` at <em>${escapeHtml(run.title)}</em>` : "") +
      ". Gotta run 'em all!",
  },
  unknown: {
    title: "Unknown code",
    body: () => "This QR code is not valid. Ask the run club to show their current code.",
  },
  not_started: {
    title: "Run has not started yet",
    body: (club) =>
      `The run of <strong>${escapeHtml(club?.name ?? "this club")}</strong> has not started yet — come back within its time window.`,
  },
  ended: {
    title: "Run has ended",
    body: (club) =>
      `The run of <strong>${escapeHtml(club?.name ?? "this club")}</strong> has ended — this code is no longer valid.`,
  },
  already_collected: {
    title: "Already collected",
    body: (club) => `You already collected the stamp of <strong>${escapeHtml(club?.name ?? "this club")}</strong> in this edition.`,
  },
};

function resultScreen(result: ScanResult, club: RunClub | null = null, run: Run | null = null): Response {
  const { title, body } = RESULT_TEXT[result];
  const status = result === "unknown" ? 404 : 200;
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>rundex — ${escapeHtml(title)}</title>
  </head>
  <body data-result="${result}">
    <h1>${escapeHtml(title)}</h1>
    <p>${body(club, run)}</p>
    <p><a href="/">Back to rundex</a></p>
  </body>
</html>
`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

function redirect(location: string): Response {
  return new Response(null, { status: 302, headers: { location } });
}

/**
 * GET /scan/<qr-token>. Window and token validity are checked before any
 * login redirect, so stale or unknown codes get their result screen directly.
 * Only an active run needs a runner: logged out → redirect to the app with
 * the token preserved (/?scan=<token>), logged in → award the stamp.
 */
export async function handleScan(request: Request, env: ScanEnv, qrToken: string): Promise<Response> {
  if (!SCAN_TOKEN_RE.test(qrToken)) return resultScreen("unknown");

  const run = await getRunByQrToken(env.DB, qrToken);
  if (!run) return resultScreen("unknown");

  const club = await getRunClubById(env.DB, run.clubId);
  if (!club) return resultScreen("unknown");

  // Edition lifecycle gate (ticket #9): no runs are active before the
  // edition starts, and stamps lock after it ends — scanning is rejected in
  // both states even when the run's own time window is open.
  const edition = await getEditionById(env.DB, club.editionId);
  if (edition) {
    const status = editionStatus(edition, new Date());
    if (status === "upcoming") return resultScreen("not_started", club, run);
    if (status === "ended") return resultScreen("ended", club, run);
  }

  // Server-side gate: the QR is valid only within the run's start–end window.
  const windowStatus = runWindowStatus(run, new Date());
  if (windowStatus === "not_started") return resultScreen("not_started", club, run);
  if (windowStatus === "ended") return resultScreen("ended", club, run);

  const runner = await currentRunner(request, env);
  if (!runner) {
    // Preserve the scan token through the magic-link login (ticket #3 verify
    // redirects back to /scan/<token> when a scan param is present).
    return redirect(`/?scan=${encodeURIComponent(qrToken)}`);
  }

  // Idempotent per (runner, club, edition): one stamp per club per edition.
  const existing = await getStampForRunnerClubEdition(env.DB, runner.id, club.id, club.editionId);
  if (existing) return resultScreen("already_collected", club, run);

  try {
    await insertStamp(env.DB, {
      id: crypto.randomUUID(),
      runnerId: runner.id,
      clubId: club.id,
      editionId: club.editionId,
      runId: run.id,
      scannedAt: new Date().toISOString(),
    });
  } catch (err) {
    // Backstop: a racing scan hit UNIQUE (runner_id, club_id, edition_id).
    if (err instanceof Error && err.message.includes("UNIQUE constraint failed")) {
      return resultScreen("already_collected", club, run);
    }
    throw err;
  }

  // Ticket #7: when this stamp covers every club of the edition, record the
  // completion for this runner (idempotent per runner+edition).
  const editionClubs = await getClubsForEdition(env.DB, club.editionId);
  const runnerStamps = await getStampsForRunner(env.DB, runner.id, club.editionId);
  if (isEditionComplete(runnerStamps.length, editionClubs.length) && !(await getEditionCompletion(env.DB, runner.id, club.editionId))) {
    await recordEditionCompletion(env.DB, {
      id: crypto.randomUUID(),
      runnerId: runner.id,
      editionId: club.editionId,
      completedAt: new Date().toISOString(),
    });
  }

  return resultScreen("success", club, run);
}
