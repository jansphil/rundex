// Club QR display view (ticket #8): a full-screen page per run, served at
// GET /club/runs/:runId/qr behind the club session (club-scoped, like the run
// API). The QR code is rendered client-side from the scan URL
// (<origin>/scan/<qrToken>) with the small `qrcode` library; the validity
// window (start–end, Europe/Berlin) is shown next to it, and once the end
// time has passed the view shows "run ended" (informational only — the scan
// endpoint rejects ended runs server-side regardless).

import { currentClubAuth, type ClubEnv } from "./club";
import { escapeHtml } from "./http";
import { getRunForClub, type Run } from "@rundex/db";

const berlinDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const berlinTimeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Validity window of a run as shown next to the QR, e.g. "2027-03-06 · 07:00–09:00 (Europe/Berlin)". */
export function formatRunWindow(run: Run): string {
  const start = new Date(Date.parse(run.startTime));
  const end = new Date(Date.parse(run.endTime));
  const date = berlinDateFormat.format(start);
  const startTime = berlinTimeFormat.format(start);
  const endTime = berlinTimeFormat.format(end);
  return `${date} · ${startTime}–${endTime} (Europe/Berlin)`;
}

/**
 * Whether the run's end time has passed (client-side informational state).
 * Ended at t >= endTime — same boundary as the server-side scan gate
 * (runWindowStatus), so the view never shows a code as valid after the
 * server would reject it.
 */
export function runEnded(run: Run, now: Date): boolean {
  return now.getTime() >= Date.parse(run.endTime);
}

function qrViewPage(origin: string, run: Run, ended: boolean): string {
  const scanUrl = `${origin}/scan/${run.qrToken}`;
  const windowText = formatRunWindow(run);
  const endedBanner = ended ? `<p id="ended-banner" role="status">Run ended</p>` : `<p id="ended-banner" role="status" hidden></p>`;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(run.title)} — QR — rundex</title>
    <style>
      :root { color-scheme: dark; }
      body { margin: 0; min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1.5rem; background: #111; color: #f5f5f5; font-family: system-ui, sans-serif; text-align: center; padding: 1rem; box-sizing: border-box; }
      h1 { font-size: clamp(1.2rem, 4vw, 2rem); margin: 0; }
      #qr-wrap { background: #fff; padding: 1rem; border-radius: 1rem; line-height: 0; }
      /* !important: the qrcode library sets inline width/height (480px) on the
         canvas, which would overflow a phone viewport; these must win. */
      #qr-wrap canvas { width: min(80vw, 60vh) !important; height: auto !important; }
      #qr-wrap.ended { opacity: 0.35; }
      #window { font-size: clamp(1rem, 3vw, 1.5rem); margin: 0; }
      #scan-url { font-size: 0.8rem; color: #999; word-break: break-all; margin: 0; }
      #ended-banner { font-size: clamp(1.5rem, 6vw, 3rem); font-weight: 700; color: #ffb4b4; margin: 0; }
      a { color: #9ecbff; }
    </style>
  </head>
  <body data-scan-url="${escapeHtml(scanUrl)}" data-end-time="${escapeHtml(run.endTime)}" data-run-ended="${ended}">
    <h1>${escapeHtml(run.title)}</h1>
    <div id="qr-wrap"${ended ? ' class="ended"' : ""}>
      <canvas id="qr-canvas" width="480" height="480" aria-label="QR code for this run"></canvas>
    </div>
    <p id="window">Valid: ${escapeHtml(windowText)}</p>
    ${endedBanner}
    <p id="scan-url">${escapeHtml(scanUrl)}</p>
    <p><a href="/">← Back to rundex</a></p>
    <script src="/vendor/qrcode.js"></script>
    <script>
      (function () {
        var scanUrl = document.body.getAttribute("data-scan-url");
        var endTime = document.body.getAttribute("data-end-time");
        var canvas = document.getElementById("qr-canvas");
        // Render the QR client-side from the scan URL with the qrcode library.
        if (window.QRCode && canvas) {
          window.QRCode.toCanvas(canvas, scanUrl, { width: 480, margin: 1, errorCorrectionLevel: "M" });
        }
        // Informational ended state, re-evaluated client-side; the server
        // rejects scans of ended runs regardless.
        var ENDED_TEXT = ["Run", "ended"].join(" ");
        function refresh() {
          var ended = Date.now() >= Date.parse(endTime);
          var banner = document.getElementById("ended-banner");
          banner.hidden = !ended;
          if (ended) banner.textContent = ENDED_TEXT;
          document.getElementById("qr-wrap").classList.toggle("ended", ended);
          document.body.setAttribute("data-run-ended", String(ended));
        }
        refresh();
      })();
    </script>
  </body>
</html>
`;
}

export async function handleQrView(request: Request, env: ClubEnv, runId: string): Promise<Response> {
  const auth = await currentClubAuth(request, env);
  if (!auth) return Response.json({ error: "not authenticated" }, { status: 401 });
  // Scoped by club: another club's run is indistinguishable from a nonexistent one.
  const run = await getRunForClub(env.DB, auth.club.id, runId);
  if (!run) return Response.json({ error: "run not found" }, { status: 404 });
  const origin = new URL(request.url).origin;
  const ended = runEnded(run, new Date());
  return new Response(qrViewPage(origin, run, ended), {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}
