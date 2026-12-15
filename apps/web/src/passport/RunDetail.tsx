import { useEffect, useState } from "react";
import type { StampImpression } from "@rundex/domain";
import { passportApi, publicApi, type ClubDetail, type PassportClub, type PublicRun } from "../lib/api";
import { appleMapsUrl, googleMapsUrl, mapQuery, runLongDate, timeWindow } from "../lib/text";
import { StampMemento, type StampMementoData } from "./StampMemento";

// Runner-facing run detail page (#/runs/:id), as the prototype run.html:
// back link, hero with the hosting club's logo, the memento panel, then a
// two-column layout with the date line and Distance/Pace facts on the left
// and the meeting point card with a Google Maps link on the right.

export function RunDetailView({ run, memento, passportIndex }: {
  run: PublicRun;
  memento?: StampMementoData;
  passportIndex?: number;
}) {
  return (
    <article aria-label={`Run ${run.title}`}>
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
      {memento && <StampMemento {...memento} passportIndex={passportIndex} />}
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
  demoImpressionForClub,
  demoStampForClub,
  passportClubs,
}: {
  runId: string;
  fromClub?: string;
  demoImpressionForClub?: (clubId: string) => StampImpression | undefined;
  demoStampForClub?: (clubId: string) => Pick<StampMementoData, "collectedAt" | "runTitle"> | null;
  passportClubs?: PassportClub[];
}) {
  const [run, setRun] = useState<PublicRun | null>(null);
  const [detail, setDetail] = useState<ClubDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setRun(null);
    setDetail(null);
    setError(null);
    publicApi
      .run(runId)
      .then((r) => {
        if (!active) return;
        setRun(r);
        // The club endpoint is public and includes the runner's stamp when logged in.
        return passportApi
          .club(r.clubId)
          .then((clubDetail) => {
            if (active) setDetail(clubDetail);
          })
          .catch(() => undefined);
      })
      .catch(() => {
        if (active) setError("Run not found.");
      });
    return () => { active = false; };
  }, [runId]);

  const club = detail?.club;
  const stamp = detail?.stamp;
  const demo = club ? demoStampForClub?.(club.id) : null;
  const impression = stamp?.impression ?? (club ? demoImpressionForClub?.(club.id) : undefined);
  const memento: StampMementoData | undefined = club && {
    clubId: club.id,
    name: club.name,
    logoUrl: club.logoUrl,
    stampUrl: club.stampUrl,
    stamped: !!stamp || !!demo || !!impression,
    impression,
    collectedAt: stamp?.scannedAt ?? demo?.collectedAt,
    runTitle: stamp?.runTitle ?? demo?.runTitle ?? null,
  };
  const passportIndex = run && passportClubs?.findIndex((entry) => entry.id === run.clubId);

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
      {run && <RunDetailView run={run} memento={memento} passportIndex={passportIndex ?? undefined} />}
    </main>
  );
}
