// Scan-to-stamp core flow (ticket #5): GET /scan/<qr-token> is the URL a phone
// camera opens. The run window (start–end, Europe/Berlin) is enforced
// server-side; a logged-out runner is redirected to the app with the token
// preserved (/?scan=<token>) and the stamp is applied right after sign-in
// (spec #67: the SPA holds the token through Firebase sign-in, then navigates
// back to /scan/<token> once the session cookie is set). Stamping is
// idempotent per (runner, club, edition) — the UNIQUE constraint is the
// backstop. A successful award returns to the passport. Invalid, early, ended,
// and repeated scans retain their own result screens.
//
// Result pages are bilingual (German first, then English) — no language
// detection needed, both languages are always shown.

import { editionStatus, isEditionComplete, runWindowStatus, type ScanResult } from "@rundex/domain";
import {
  getClubsForEdition,
  getEditionById,
  getEditionCompletion,
  getRunByQrToken,
  getRunClubById,
  getStampForRunnerClubEdition,
  getStampsForRunner,
  recordEditionCompletion,
  type RunClub,
} from "@rundex/db";
import { currentRunner, SCAN_TOKEN_RE, type AuthEnv } from "./auth";
import { escapeHtml, redirect } from "./http";
import { insertStampOnce } from "./stampAward";

type ScanError = Exclude<ScanResult, "success">;

interface BilingualText {
  de: { title: string; body: (club: RunClub | null) => string };
  en: { title: string; body: (club: RunClub | null) => string };
}

const RESULT_TEXT: Record<ScanError, BilingualText> = {
  unknown: {
    de: {
      title: "Unbekannter Code",
      body: () => "Dieser QR-Code ist nicht gültig. Bitte den Laufclub, seinen aktuellen Code zu zeigen.",
    },
    en: {
      title: "Unknown code",
      body: () => "This QR code is not valid. Ask the run club to show their current code.",
    },
  },
  not_started: {
    de: {
      title: "Lauf hat noch nicht begonnen",
      body: (club) =>
        `Der Lauf von <strong>${escapeHtml(club?.name ?? "diesem Club")}</strong> hat noch nicht begonnen — komm innerhalb seines Zeitfensters wieder.`,
    },
    en: {
      title: "Run has not started yet",
      body: (club) =>
        `The run of <strong>${escapeHtml(club?.name ?? "this club")}</strong> has not started yet — come back within its time window.`,
    },
  },
  ended: {
    de: {
      title: "Lauf ist beendet",
      body: (club) =>
        `Der Lauf von <strong>${escapeHtml(club?.name ?? "diesem Club")}</strong> ist beendet — dieser Code ist nicht mehr gültig.`,
    },
    en: {
      title: "Run has ended",
      body: (club) =>
        `The run of <strong>${escapeHtml(club?.name ?? "this club")}</strong> has ended — this code is no longer valid.`,
    },
  },
  already_collected: {
    de: {
      title: "Bereits gesammelt",
      body: (club) => `Du hast den Stempel von <strong>${escapeHtml(club?.name ?? "diesem Club")}</strong> in dieser Edition bereits gesammelt.`,
    },
    en: {
      title: "Already collected",
      body: (club) => `You already collected the stamp of <strong>${escapeHtml(club?.name ?? "this club")}</strong> in this edition.`,
    },
  },
};

function resultScreen(result: ScanError, club: RunClub | null = null): Response {
  const text = RESULT_TEXT[result];
  const status = result === "unknown" ? 404 : 200;
  const html = `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>rundex — ${escapeHtml(text.de.title)} / ${escapeHtml(text.en.title)}</title>
  </head>
  <body data-result="${result}">
    <section lang="de">
      <h1>${escapeHtml(text.de.title)}</h1>
      <p>${text.de.body(club)}</p>
    </section>
    <hr />
    <section lang="en">
      <h1>${escapeHtml(text.en.title)}</h1>
      <p>${text.en.body(club)}</p>
    </section>
    <p><a href="/">rundex</a></p>
  </body>
</html>
`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

/**
 * GET /scan/<qr-token>. Window and token validity are checked before any
 * login redirect, so stale or unknown codes get their result screen directly.
 * Only an active run needs a runner: logged out → redirect to the app with
 * the token preserved (/?scan=<token>), logged in → award the stamp.
 */
export async function handleScan(request: Request, env: AuthEnv, qrToken: string): Promise<Response> {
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
    if (status === "upcoming") return resultScreen("not_started", club);
    if (status === "ended") return resultScreen("ended", club);
  }

  // Server-side gate: the QR is valid only within the run's start–end window.
  const windowStatus = runWindowStatus(run, new Date());
  if (windowStatus === "not_started") return resultScreen("not_started", club);
  if (windowStatus === "ended") return resultScreen("ended", club);

  const runner = await currentRunner(request, env);
  if (!runner) {
    // Preserve the scan token through sign-in (spec #67): the SPA holds it
    // across Firebase sign-in and navigates back to /scan/<token> once the
    // session cookie is set.
    return redirect(`/?scan=${encodeURIComponent(qrToken)}`);
  }

  // Idempotent per (runner, club, edition): one stamp per club per edition.
  const existing = await getStampForRunnerClubEdition(env.DB, runner.id, club.id, club.editionId);
  if (existing) return resultScreen("already_collected", club);

  // The UNIQUE (runner_id, club_id, edition_id) constraint is the backstop for
  // racing scans; a duplicate insert renders as already_collected.
  const awarded = await insertStampOnce(env.DB, {
    id: crypto.randomUUID(),
    runnerId: runner.id,
    clubId: club.id,
    editionId: club.editionId,
    runId: run.id,
    scannedAt: new Date().toISOString(),
  });
  if (awarded === "duplicate") return resultScreen("already_collected", club);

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

  return redirect(`/?collected=${encodeURIComponent(club.id)}`);
}
