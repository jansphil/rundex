import { useEffect, useState } from "react";
import { publicApi, type PublicRun } from "../lib/api";
import { mapsUrl, runLongDate, timeWindow } from "../lib/text";

// Runner-facing run detail page (#/runs/:id while logged in), styled after
// the prototype run page: big title with the hosting club, a date line and
// facts on the left, the meeting point card with a Google Maps link on the
// right. Dev aid: in dev mode the API also returns the run's QR scan token
// to logged-in runners, shown here as a "collect" link.

export function RunDetailView({ run }: { run: PublicRun }) {
  return (
    <article aria-label={`Run ${run.title}`}>
      <div className="run-hero">
        <div>
          <h1>{run.title}</h1>
          <p className="club-name">
            Hosted by{" "}
            <a className="host-link" href={`#/clubs/${encodeURIComponent(run.clubId)}`}>
              {run.clubName}
            </a>
          </p>
        </div>
      </div>
      <div className="run-layout">
        <section aria-label="Run information">
          <p className="date-line">
            {runLongDate(run.date)}
            <br />
            {timeWindow(run.startTime, run.endTime)} (Europe/Berlin)
          </p>
          <div className="facts">
            <div className="fact">
              <span className="label">Date</span>
              <span className="value">{run.date}</span>
            </div>
            <div className="fact">
              <span className="label">Time</span>
              <span className="value">{timeWindow(run.startTime, run.endTime)}</span>
            </div>
          </div>
          {run.qrToken && (
            <p className="dev-collect-link">
              <a href={`/scan/${encodeURIComponent(run.qrToken)}`}>Collect QR code (dev)</a>
            </p>
          )}
        </section>
        {run.meetingPoint && (
          <section className="meeting" aria-label="Meeting point">
            <h2>Meeting point</h2>
            <p>
              <strong>{run.meetingPoint}</strong>
            </p>
            <a className="map" href={mapsUrl(run.meetingPoint)} target="_blank" rel="noopener noreferrer">
              Open in Google Maps
            </a>
          </section>
        )}
      </div>
      <p>
        <a className="back" href="#/runs">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M19 12H5m7-7-7 7 7 7" />
          </svg>
          All upcoming runs
        </a>
      </p>
    </article>
  );
}

export default function RunDetail({ runId }: { runId: string }) {
  const [run, setRun] = useState<PublicRun | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRun(null);
    setError(null);
    publicApi
      .run(runId)
      .then(setRun)
      .catch(() => setError("Run not found."));
  }, [runId]);

  return (
    <main>
      <p>
        <a className="back" href="#/">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M19 12H5m7-7-7 7 7 7" />
          </svg>
          Back to passport
        </a>
      </p>
      {error && <p role="alert">{error}</p>}
      {!run && !error && <p>Loading…</p>}
      {run && <RunDetailView run={run} />}
    </main>
  );
}
