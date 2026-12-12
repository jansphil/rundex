import { useEffect, useState } from "react";
import { passportApi, publicApi, type ClubDetail, type PublicRun } from "../lib/api";
import { mapsUrl, runLongDate, timeWindow } from "../lib/text";
import { StampShape } from "./StampShape";

/** Club passport status shown as a memento panel on the run page (prototype delight.js). */
export interface RunMemento {
  clubId: string;
  name: string;
  logoUrl: string | null;
  stamped: boolean;
}

// Runner-facing run detail page (#/runs/:id while logged in), styled after
// the prototype run page: big title with the hosting club, a date line and
// facts on the left, the meeting point card with a Google Maps link on the
// right. Dev aid: in dev mode the API also returns the run's QR scan token
// to logged-in runners, shown here as a "collect" link.

export function RunDetailView({ run, memento, fromClub }: { run: PublicRun; memento?: RunMemento; fromClub?: string }) {
  return (
    <article aria-label={`Run ${run.title}`}>
      {memento && (
        <aside className={`rundex-memento ${memento.stamped ? "collected" : "uncollected"}`} aria-label={`${memento.name} passport status`}>
          <div className="rundex-memento-mark">{<StampShape logoUrl={memento.logoUrl} stamped={memento.stamped} />}</div>
          <div className="rundex-memento-copy">
            <strong>{memento.name}</strong>
            <p>{memento.stamped ? "Stamp collected — this crew is in your passport." : "No stamp from this crew yet."}</p>
            <a href={memento.stamped ? `#/stamps/${encodeURIComponent(memento.clubId)}` : `#/clubs/${encodeURIComponent(memento.clubId)}`}>
              {memento.stamped ? "View stamp" : "Meet this club"}
            </a>
          </div>
        </aside>
      )}
      <div className="run-hero">
        {memento?.logoUrl ? <img src={memento.logoUrl} alt="" className="club-logo vivid" /> : null}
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
            {run.distance && (
              <div className="fact">
                <span className="label">Distance</span>
                <span className="value">{run.distance}</span>
              </div>
            )}
            {run.pace && (
              <div className="fact">
                <span className="label">Pace</span>
                <span className="value">{run.pace}</span>
              </div>
            )}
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

export default function RunDetail({ runId, fromClub }: { runId: string; fromClub?: string }) {
  const [run, setRun] = useState<PublicRun | null>(null);
  const [memento, setMemento] = useState<RunMemento | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRun(null);
    setMemento(null);
    setError(null);
    publicApi
      .run(runId)
      .then((r) => {
        setRun(r);
        // The club endpoint is public and includes the runner's stamp when logged in.
        return passportApi
          .club(r.clubId)
          .then((detail: ClubDetail) =>
            setMemento({ clubId: detail.club.id, name: detail.club.name, logoUrl: detail.club.logoUrl, stamped: !!detail.stamp })
          )
          .catch(() => undefined);
      })
      .catch(() => setError("Run not found."));
  }, [runId]);

  return (
    <main className="detail-main">
      <p>
        <a className="back" href={fromClub ? `#/clubs/${encodeURIComponent(fromClub)}` : "#/"}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M19 12H5m7-7-7 7 7 7" />
          </svg>
          {fromClub ? (run?.clubName ?? "Back to club") : "Back to passport"}
        </a>
      </p>
      {error && <p role="alert">{error}</p>}
      {!run && !error && <p>Loading…</p>}
      {run && <RunDetailView run={run} memento={memento ?? undefined} fromClub={fromClub} />}
    </main>
  );
}
