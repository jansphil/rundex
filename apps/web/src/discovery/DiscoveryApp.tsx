import { useEffect, useState } from "react";
import { passportApi, publicApi, type ClubDetail, type Edition, type PublicClub, type PublicRun } from "../lib/api";
import { appleMapsUrl, editionStatusLabel, editionStatusText, googleMapsUrl, mapQuery, runDateParts, runLongDate, timeWindow } from "../lib/text";
import SiteHeader from "../SiteHeader";
import SiteFooter from "../SiteFooter";

// Public discovery pages (ticket #6), no login required, styled after the
// rundex prototype: the list of all Run Clubs of the current Edition, the
// list of upcoming Runs, and the club and run detail views. Hash-routed
// (#/clubs, #/clubs/:id, #/runs, #/runs/:id) so the static SPA works without
// server-side fallback. #/clubs/:id is the same hash the logged-in Passport
// app uses for its club detail.

export type DiscoveryRoute =
  | { name: "clubs" }
  | { name: "club"; id: string }
  | { name: "runs" }
  | { name: "run"; id: string }
  | { name: "home" };

export function parseDiscoveryRoute(hash: string): DiscoveryRoute {
  const h = hash.replace(/^#\/?/, "");
  if (h === "clubs") return { name: "clubs" };
  const clubMatch = h.match(/^clubs\/([A-Za-z0-9-]+)$/);
  if (clubMatch) return { name: "club", id: clubMatch[1] };
  if (h === "runs") return { name: "runs" };
  const runMatch = h.match(/^runs\/([A-Za-z0-9-]+)$/);
  if (runMatch) return { name: "run", id: runMatch[1] };
  return { name: "home" };
}

export default function DiscoveryApp({ route }: { route: DiscoveryRoute }) {
  return (
    <>
      <SiteHeader />
      <main>
        <nav aria-label="Discovery" className="discovery-nav">
          <a href="#/">rundex</a>
          <a href="#/clubs">Clubs</a>
          <a href="#/runs">Upcoming runs</a>
        </nav>
        {route.name === "clubs" && <ClubsPage />}
        {route.name === "club" && <ClubDetailPage id={route.id} />}
        {route.name === "runs" && <RunsPage />}
        {route.name === "run" && <RunDetailPage id={route.id} />}
      </main>
      <SiteFooter />
    </>
  );
}

function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <p>
      <a className="back" href={href}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M19 12H5m7-7-7 7 7 7" />
        </svg>
        {children}
      </a>
    </p>
  );
}

function Chevron() {
  return (
    <svg className="row-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}

/** Club initials for the list badge (e.g. "Laufclub Rheinufer" → "LR"). */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

function ClubsPage() {
  const [state, setState] = useState<{ edition: Edition | null; clubs: PublicClub[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicApi
      .clubs()
      .then(setState)
      .catch(() => setError("Could not load the clubs."));
  }, []);

  return (
    <section aria-label="Run clubs">
      <div className="section-title">
        <div>
          <h1>Meet the clubs</h1>
          <p>Find your next crew. One run at a time.</p>
        </div>
        {state?.clubs && <span className="tag">{state.clubs.length} CLUBS TO DISCOVER</span>}
      </div>
      {state?.edition && (
        <p data-edition-status={state.edition.status}>
          Participating in {state.edition.city} · {state.edition.startDate} – {state.edition.endDate} ·{" "}
          <strong>{editionStatusLabel(state.edition.status)}</strong>
        </p>
      )}
      {state?.edition && <p role="status">{editionStatusText(state.edition.status)}</p>}
      {error && <p role="alert">{error}</p>}
      {!state && !error && <p>Loading…</p>}
      {state && <ClubList clubs={state.clubs} />}
    </section>
  );
}

/** Presentational club list — exported for tests. */
export function ClubList({ clubs }: { clubs: PublicClub[] }) {
  if (clubs.length === 0) return <p>No run clubs yet.</p>;
  return (
    <ul aria-label="Run clubs of the current edition" className="club-list">
      {clubs.map((club) => (
        <li key={club.id}>
          <a className="club-row" href={`#/clubs/${encodeURIComponent(club.id)}`}>
            <span className="badge" aria-hidden="true">
              {club.logoUrl ? <img src={club.logoUrl} alt="" /> : initials(club.name)}
            </span>
            <div>
              <h3>
                <strong>{club.name}</strong>
              </h3>
              {club.description ? <p>{club.description}</p> : null}
            </div>
            <Chevron />
          </a>
        </li>
      ))}
    </ul>
  );
}

function ClubDetailPage({ id }: { id: string }) {
  const [detail, setDetail] = useState<ClubDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // GET /api/clubs/:id is public; the stamp field is only set when a runner
    // session exists, which the logged-out discovery app never has.
    passportApi
      .club(id)
      .then(setDetail)
      .catch(() => setError("Run club not found."));
  }, [id]);

  return (
    <section aria-label="Run club detail">
      {error && <p role="alert">{error}</p>}
      {!detail && !error && <p>Loading…</p>}
      {detail && <PublicClubDetail detail={detail} />}
    </section>
  );
}

/** Presentational club detail — exported for tests. */
export function PublicClubDetail({ detail }: { detail: ClubDetail }) {
  const { club, runs } = detail;
  return (
    <article aria-label={`Run club ${club.name}`}>
      <BackLink href="#/clubs">All run clubs</BackLink>
      <div className="club-hero">
        {club.logoUrl ? <img src={club.logoUrl} alt="" className="club-logo" /> : null}
        <div>
          <h1>{club.name}</h1>
          <p className="sub">Run club</p>
        </div>
      </div>
      <p>{club.description || "No description yet."}</p>
      <h2>Upcoming runs</h2>
      {runs.length === 0 ? (
        <p>No upcoming runs right now.</p>
      ) : (
        <ul aria-label="Upcoming runs of this club" className="runs">
          {runs.map((run) => {
            const { month, day } = runDateParts(run.date);
            return (
              <li key={run.id}>
                <a className="run-link" href={`#/runs/${run.id}`}>
                  <span className="run-date">
                    <span>{month}</span>
                    <strong>{day}</strong>
                  </span>
                  <div className="run-body">
                    <h3>
                      <strong>{run.title}</strong>
                    </h3>
                    <RunFacts run={run} />
                  </div>
                  <Chevron />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

function RunsPage() {
  const [runs, setRuns] = useState<PublicRun[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicApi
      .runs()
      .then((body) => setRuns(body.runs))
      .catch(() => setError("Could not load the runs."));
  }, []);

  return (
    <section aria-label="Upcoming runs">
      <div className="section-title">
        <div>
          <h1>Upcoming runs</h1>
          <p>Show up, run together, collect the story.</p>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {!runs && !error && <p>Loading…</p>}
      {runs && <RunList runs={runs} />}
    </section>
  );
}

/** Presentational run list — exported for tests. */
export function RunList({ runs }: { runs: PublicRun[] }) {
  if (runs.length === 0) return <p>No upcoming runs.</p>;
  return (
    <ul aria-label="Upcoming runs" className="runs-list">
      {runs.map((run) => {
        const { month, day } = runDateParts(run.date);
        return (
          <li key={run.id}>
            <a className="run-link" href={`#/clubs/${encodeURIComponent(run.clubId)}`}>
              <span className="run-date">
                <span>{month}</span>
                <strong>{day}</strong>
              </span>
              <div className="run-body">
                <h3>
                  <strong>{run.title}</strong>
                </h3>
                <span className="run-host">{run.clubName}</span>
                <RunFacts run={run} />
              </div>
              <Chevron />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function RunDetailPage({ id }: { id: string }) {
  const [run, setRun] = useState<PublicRun | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicApi
      .run(id)
      .then(setRun)
      .catch(() => setError("Run not found."));
  }, [id]);

  return (
    <section aria-label="Run detail">
      <BackLink href="#/runs">All upcoming runs</BackLink>
      {error && <p role="alert">{error}</p>}
      {!run && !error && <p>Loading…</p>}
      {run && <RunDetail run={run} />}
    </section>
  );
}

/** Presentational run detail — exported for tests. */
export function RunDetail({ run }: { run: PublicRun }) {
  return (
    <article aria-label={`Run ${run.title}`}>
      <div className="run-hero">
        <div>
          <h1>{run.title}</h1>
          <p className="club-name">
            Hosted by{" "}
            <a className="host-link" href={`#/clubs/${encodeURIComponent(run.clubId)}`}>
              <strong>{run.clubName}</strong>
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
          {run.description && <p className="run-description">{run.description}</p>}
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

function RunFacts({ run }: { run: PublicRun }) {
  return (
    <p className="run-details">
      {run.date} · {timeWindow(run.startTime, run.endTime)} (Europe/Berlin)
      {run.distance ? ` · ${run.distance}` : ""}
      {run.pace ? ` · ${run.pace}` : ""}
      {run.meetingPointLabel ? ` · Meeting point: ${run.meetingPointLabel}` : ""}
    </p>
  );
}
