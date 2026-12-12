import { useEffect, useState } from "react";
import { passportApi, publicApi, type Me, type PassportBody, type PublicClub, type PublicRun } from "../lib/api";
import { PassportHome } from "./PassportHome";
import RunsTab, { RunsList } from "./RunsTab";
import ClubDetail from "./ClubDetail";
import StampDetail from "./StampDetail";
import RunDetail from "./RunDetail";
import SiteHeader from "../SiteHeader";
import SiteFooter from "../SiteFooter";

// Runner-facing Passport app (spec issue #18, ADR-0002): the Passport is the
// home screen with the Runs list; hash routes #/clubs/:id, #/stamps/:clubId
// and #/runs/:id render the club, stamp and run detail pages.

type Tab = "passport" | "runs";

type Route =
  | { name: "tabs"; tab: Tab }
  | { name: "club"; id: string }
  | { name: "stamp"; clubId: string }
  | { name: "run"; id: string; fromClub?: string };

export function parsePassportRoute(hash: string): Route {
  const h = hash.replace(/^#\/?/, "");
  const clubMatch = h.match(/^clubs\/([A-Za-z0-9-]+)$/);
  if (clubMatch) return { name: "club", id: clubMatch[1] };
  const stampMatch = h.match(/^stamps\/([A-Za-z0-9-]+)$/);
  if (stampMatch) return { name: "stamp", clubId: stampMatch[1] };
  const runMatch = h.match(/^runs\/([A-Za-z0-9-]+)(?:\?from=clubs\/([A-Za-z0-9-]+))?$/);
  if (runMatch) return { name: "run", id: runMatch[1], fromClub: runMatch[2] };
  if (h === "runs") return { name: "tabs", tab: h };
  return { name: "tabs", tab: "passport" };
}

// Demo-only simulated stamp collection (prototype behavior): collected demo
// stamps live in this browser's localStorage and are merged over the API
// passport. The QR display page is gone, so collecting is simulated here.
const DEMO_STAMPS_KEY = "rundex-demo-stamps";
const DEMO_DETAILS_KEY = "rundex-demo-stamp-details";

function loadDemoStamps(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(DEMO_STAMPS_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export default function PassportApp({ profile, onProfileChange, onLogout }: { profile: Me; onProfileChange: (p: Me) => void; onLogout: () => void }) {
  const [route, setRoute] = useState<Route>(() => parsePassportRoute(window.location.hash));
  const [passport, setPassport] = useState<PassportBody | null>(null);
  const [passportError, setPassportError] = useState<string | null>(null);
  // Public club list (names for the simulate dialog) and upcoming runs shown
  // underneath the passport on the home tab.
  const [clubs, setClubs] = useState<PublicClub[]>([]);
  const [runs, setRuns] = useState<PublicRun[]>([]);
  const [demoStamps, setDemoStamps] = useState<string[]>(() => loadDemoStamps());
  const [simulateOpen, setSimulateOpen] = useState(false);
  // Two-step simulate dialog: pick a club, then the run you joined.
  const [simulateClub, setSimulateClub] = useState<string | null>(null);
  // Club currently playing the collect "press" animation on its page, and
  // the stamp that pulses on the passport grid afterwards.
  const [collecting, setCollecting] = useState<string | null>(null);
  const [justCollected, setJustCollected] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Prototype toast: after a simulated collect, confirm on the passport.
  useEffect(() => {
    if (!justCollected) return;
    setToast("Stamp collected! Keep the good runs going.");
    const t = window.setTimeout(() => {
      setToast(null);
      setJustCollected(null);
    }, 3000);
    return () => window.clearTimeout(t);
  }, [justCollected]);

  useEffect(() => {
    const onHashChange = () => setRoute(parsePassportRoute(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    passportApi
      .passport()
      .then(setPassport)
      .catch(() => setPassportError("Could not load your passport."));
    publicApi.clubs().then((body) => setClubs(body.clubs)).catch(() => undefined);
    publicApi.runs().then((body) => setRuns(body.runs)).catch(() => undefined);
  }, []);

  // Passport with demo-collected stamps merged in.
  const effectivePassport: PassportBody | null = passport
    ? {
        ...passport,
        clubs: passport.clubs.map((c) => ({ ...c, stamped: c.stamped || demoStamps.includes(c.id) })),
        collected: passport.clubs.filter((c) => c.stamped || demoStamps.includes(c.id)).length,
      }
    : null;

  // Two-step simulate: pick the club in the dialog, then the run you joined.
  // The stamp is stored locally (demo-only), then the club page plays the
  // prototype's "press" animation (see ClubDetail).
  function simulateCollect(clubId: string, run: PublicRun | null) {
    const already = effectivePassport?.clubs.find((c) => c.id === clubId)?.stamped ?? false;
    if (!already) {
      const next = [...demoStamps, clubId];
      setDemoStamps(next);
      try {
        localStorage.setItem(DEMO_STAMPS_KEY, JSON.stringify(next));
        const details = JSON.parse(localStorage.getItem(DEMO_DETAILS_KEY) ?? "{}");
        details[clubId] = { collectedAt: new Date().toISOString(), runTitle: run?.title ?? null, runDate: run?.date ?? null };
        localStorage.setItem(DEMO_DETAILS_KEY, JSON.stringify(details));
      } catch {
        // storage unavailable — the demo stamp lives only in state
      }
    }
    setSimulateOpen(false);
    setSimulateClub(null);
    setJustCollected(clubId);
    setCollecting(clubId);
    navigate(`#/clubs/${encodeURIComponent(clubId)}`);
  }

  const navigate = (hash: string) => {
    window.location.hash = hash;
  };
  const selectClub = (clubId: string) => navigate(`#/clubs/${encodeURIComponent(clubId)}`);
  const showStamp = (clubId: string) => navigate(`#/stamps/${encodeURIComponent(clubId)}`);

  if (route.name === "club")
    return (
      <>
        <SiteHeader />
        <ClubDetail
          clubId={route.id}
          onShowStamp={showStamp}
          collecting={collecting === route.id}
          onCollectDone={() => setCollecting(null)}
          demoStamped={demoStamps.includes(route.id)}
        />
      </>
    );
  if (route.name === "stamp") return <><SiteHeader /><StampDetail clubId={route.clubId} /></>;
  if (route.name === "run")
    return (
      <>
        <SiteHeader />
        <RunDetail runId={route.id} fromClub={route.fromClub} />
      </>
    );

  const tab = route.tab;
  return (
    <>
      <SiteHeader />
      <main>
      {passportError && <p role="alert">{passportError}</p>}

      {tab === "passport" && effectivePassport && (
        <PassportHome
          passport={effectivePassport}
          onSelectClub={selectClub}
          onSimulate={() => { setSimulateOpen(true); setSimulateClub(null); }}
          justCollected={justCollected}
        />
      )}
      {tab === "passport" && effectivePassport && runs.length > 0 && (
        <section aria-label="Upcoming runs" className="passport-runs">
          <div className="section-title">
            <div>
              <h2>Upcoming runs</h2>
              <p>Show up, run together, collect the story.</p>
            </div>
          </div>
          <RunsList edition={effectivePassport.edition} runs={runs} onSelectClub={selectClub} />
        </section>
      )}
      {tab === "passport" && !passport && !passportError && <p>Loading your passport…</p>}
      {tab === "passport" && effectivePassport && clubs.length > 0 && (
        <section aria-label="Meet the clubs" className="passport-runs">
          <div className="section-title">
            <div>
              <h2>Meet the clubs</h2>
              <p>Find your next crew. One run at a time.</p>
            </div>
            <span className="tag">{clubs.length} CLUBS TO DISCOVER</span>
          </div>
          <ul aria-label="Run clubs of the edition" className="club-list">
            {clubs.map((club) => {
              const stamped = effectivePassport.clubs.find((c) => c.id === club.id)?.stamped ?? false;
              return (
                <li key={club.id}>
                  <a className="club-row" href={`#/clubs/${encodeURIComponent(club.id)}`}>
                    <span className="badge" aria-hidden="true">
                      {club.logoUrl ? <img src={club.logoUrl} alt="" /> : null}
                    </span>
                    <div>
                      <h3>
                        <strong>{club.name}</strong>
                      </h3>
                      {club.description ? <p>{club.description}</p> : null}
                    </div>
                    <span className={`status${stamped ? " done" : ""}`}>{stamped ? "✓ Collected" : "To discover"}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {tab === "runs" && <RunsTab onSelectClub={selectClub} />}

      {simulateOpen && effectivePassport && (
        <div className="dialog-back open" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) { setSimulateOpen(false); setSimulateClub(null); } }}>
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
            {!simulateClub ? (
              <>
                <h2 id="dialog-title">Collect a stamp</h2>
                <p>This demo simulates scanning. Choose a club to try collecting its stamp.</p>
                <div>
                  {effectivePassport.clubs
                    .filter((c) => !c.stamped)
                    .map((c) => {
                      const club = clubs.find((pc) => pc.id === c.id);
                      return (
                        <button key={c.id} type="button" className="choice" onClick={() => setSimulateClub(c.id)}>
                          {club?.name ?? c.id}
                        </button>
                      );
                    })}
                  {effectivePassport.clubs.every((c) => c.stamped) && <p>You collected every stamp. Nice running!</p>}
                </div>
              </>
            ) : (
              <>
                <h2 id="dialog-title">Which run did you join?</h2>
                <p>Choose a run with {clubs.find((c) => c.id === simulateClub)?.name ?? "this club"}, or continue without one.</p>
                <div>
                  {runs
                    .filter((r) => r.clubId === simulateClub)
                    .map((r) => (
                      <button key={r.id} type="button" className="choice" onClick={() => simulateCollect(simulateClub, r)}>
                        {r.title} · {r.date}
                      </button>
                    ))}
                  <button type="button" className="choice" onClick={() => simulateCollect(simulateClub, null)}>
                    No specific run
                  </button>
                </div>
              </>
            )}
            <button type="button" className="close" onClick={() => { setSimulateOpen(false); setSimulateClub(null); }}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {toast && (
        <div className="toast show" role="status">
          {toast}
        </div>
      )}
      </main>
      <SiteFooter onLogout={onLogout} />
    </>
  );
}
