import { useEffect, useState } from "react";
import { passportApi, publicApi, type ClubDetail, type PublicRun } from "../lib/api";
import { appleMapsUrl, googleMapsUrl, mapQuery, runLongDate, stampCollectedDate, timeWindow } from "../lib/text";
import { StampShape } from "./StampShape";

/** Club passport status shown as a memento panel on the run page (prototype delight.js). */
export interface RunMemento {
  clubId: string;
  name: string;
  logoUrl: string | null;
  stamped: boolean;
  collectedAt?: string;
  runTitle?: string | null;
}

// Runner-facing run detail page (#/runs/:id), as the prototype run.html:
// back link, hero with the hosting club's logo, the memento panel, then a
// two-column layout with the date line and Distance/Pace facts on the left
// and the meeting point card with a Google Maps link on the right.

export function RunDetailView({ run, memento }: { run: PublicRun; memento?: RunMemento }) {
  return (
    <article aria-label={`Run ${run.title}`}>
      {memento && (
        <aside className={`rundex-memento ${memento.stamped ? "collected" : "uncollected"}`} aria-label={`${memento.name} passport status`}>
          <div className="rundex-memento-mark">
            <StampShape logoUrl={memento.logoUrl} stamped={memento.stamped} />
          </div>
          <div className="rundex-memento-copy">
            <strong>{memento.stamped ? "In your passport" : "A stamp to discover"}</strong>
            {memento.stamped ? (
              <>
                <p>{memento.collectedAt ? `Collected ${stampCollectedDate(memento.collectedAt)}.` : "Collected."}</p>
                <p>{memento.runTitle ? `Run: ${memento.runTitle}` : "Run not recorded."}</p>
              </>
            ) : (
              <p>Run with {memento.name} and collect their stamp.</p>
            )}
            <a href="#/">See your passport</a>
          </div>
        </aside>
      )}
      <div className="run-hero">
        {memento?.logoUrl ? <img src={memento.logoUrl} alt="" className="club-logo vivid" /> : null}
        <div>
          <h1>{run.title}</h1>
          <p className="club-name">
            Hosted by{" "}
            <a className="host-link" href={`#/clubs/${encodeURIComponent(run.clubId)}?from=runs/${encodeURIComponent(run.id)}`}>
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
            {timeWindow(run.startTime, run.endTime)}
          </p>
          {run.description && <p className="run-description">{run.description}</p>}
          <div className="facts">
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
        </section>
        {(run.meetingPointLabel || run.meetingPointAddress) && (
          <section className="meeting" aria-label="Meeting point">
            <h2>Meeting point</h2>
            {run.meetingPointLabel && (
              <p>
                <strong>{run.meetingPointLabel}</strong>
              </p>
            )}
            {run.meetingPointAddress && <p className="value">{run.meetingPointAddress}</p>}
            <p className="map-links">
              <a className="map" href={googleMapsUrl(mapQuery(run.meetingPointAddress, run.meetingPointLabel))} target="_blank" rel="noopener noreferrer">
                Open in Google Maps
              </a>{" "}
              <a className="map" href={appleMapsUrl(mapQuery(run.meetingPointAddress, run.meetingPointLabel))} target="_blank" rel="noopener noreferrer">
                Open in Apple Maps
              </a>
            </p>
          </section>
        )}
      </div>
    </article>
  );
}

export default function RunDetail({
  runId,
  fromClub,
  isDemoStamped,
}: {
  runId: string;
  fromClub?: string;
  isDemoStamped?: (clubId: string) => boolean;
}) {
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
            setMemento({
              clubId: detail.club.id,
              name: detail.club.name,
              logoUrl: detail.club.logoUrl,
              stamped: !!detail.stamp || (isDemoStamped?.(detail.club.id) ?? false),
              collectedAt: detail.stamp?.scannedAt,
              runTitle: detail.stamp?.runTitle,
            })
          )
          .catch(() => undefined);
      })
      .catch(() => setError("Run not found."));
  }, [runId, isDemoStamped]);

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
      {run && <RunDetailView run={run} memento={memento ?? undefined} />}
    </main>
  );
}
