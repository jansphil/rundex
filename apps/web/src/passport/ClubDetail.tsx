import { useEffect, useState } from "react";
import type { StampImpression } from "@rundex/domain";
import { passportApi, type ClubDetail } from "../lib/api";
import { RunRow } from "./RunsList";
import { StampMemento } from "./StampMemento";

interface DemoStamp {
  collectedAt: string;
  runTitle: string | null;
  runDate: string | null;
}

// Club detail page (spec issue #18, user stories 9–10, 15), in the prototype
// club.html order: hero with the club logo, the about section, the
// memento panel (collected or not), then upcoming runs.

export function ClubDetailView({
  detail,
  passportIndex,
  demoStamp = null,
  demoImpression,
}: {
  detail: ClubDetail;
  passportIndex?: number;
  demoStamp?: DemoStamp | null;
  demoImpression?: StampImpression;
}) {
  const { club, runs, stamp } = detail;
  const impression = stamp?.impression ?? demoImpression;
  const collected = !!stamp || !!demoStamp || !!demoImpression;
  const collectedAt = stamp?.scannedAt ?? demoStamp?.collectedAt;
  const runTitle = stamp?.runTitle ?? demoStamp?.runTitle ?? null;

  const header = (
    <div className="club-hero">
      {club.logoUrl ? <img src={club.logoUrl} alt="" className="club-logo vivid" /> : null}
      <div>
        <h2>{club.name}</h2>
        <p className="sub">Run club</p>
      </div>
    </div>
  );
  const detailsCard = (
    <section aria-label="Club details" className="club-details">
      <h3>About the club</h3>
      <p>{club.description || "No description yet."}</p>
    </section>
  );
  const memento = (
    <StampMemento
      stamped={collected}
      collectedAt={collectedAt}
      runTitle={runTitle}
      clubId={club.id}
      name={club.name}
      logoUrl={club.logoUrl}
      stampUrl={club.stampUrl}
      impression={impression}
      passportIndex={passportIndex}
    />
  );
  const runsCard = (
    <section aria-label="Upcoming runs" className="club-runs">
      <h3>Upcoming runs</h3>
      <p className="intro">Find your next run with {club.name}.</p>
      {runs.length === 0 ? (
        <p>No upcoming runs right now.</p>
      ) : (
        <ul className="runs">
          {runs.map((run) => (
            <li key={run.id}>
              <RunRow run={run} href={`#/runs/${encodeURIComponent(run.id)}?from=clubs/${encodeURIComponent(club.id)}`} hideClub />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
  return (
    <section aria-label={`Run club ${club.name}`}>
      {header}
      {detailsCard}
      {memento}
      {runsCard}
    </section>
  );
}

export default function ClubDetail({
  clubId,
  fromRun,
  passportIndex,
  demoStamp,
  demoImpression,
}: {
  clubId: string;
  fromRun?: string;
  passportIndex?: number;
  demoStamp?: DemoStamp | null;
  demoImpression?: StampImpression;
}) {
  const [detail, setDetail] = useState<ClubDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDetail(null);
    setError(null);
    passportApi
      .club(clubId)
      .then(setDetail)
      .catch(() => setError("Could not load this run club."));
  }, [clubId]);

  return (
    <main className="detail-main">
      <p>
        <a className="back" href={fromRun ? `#/runs/${encodeURIComponent(fromRun)}` : "#/"}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M19 12H5m7-7-7 7 7 7" />
          </svg>
          {fromRun ? "Back to run" : "Back to passport"}
        </a>
      </p>
      {error && <p role="alert">{error}</p>}
      {!detail && !error && <p>Loading…</p>}
      {detail && (
        <ClubDetailView
          detail={detail}
          passportIndex={passportIndex}
          demoStamp={demoStamp}
          demoImpression={demoImpression}
        />
      )}
    </main>
  );
}
