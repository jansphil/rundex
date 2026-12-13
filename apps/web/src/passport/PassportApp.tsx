import { useEffect, useState } from "react";
import { passportApi, publicApi, type Me, type PassportBody, type PublicClub, type PublicRun } from "../lib/api";
import { runShortDate } from "../lib/text";
import { PassportHome } from "./PassportHome";
import { RunsList } from "./RunsList";
import ClubDetail from "./ClubDetail";
import RunDetail from "./RunDetail";
import SiteHeader from "../SiteHeader";
import SiteFooter from "../SiteFooter";

// Runner-facing Passport app (spec issue #18, ADR-0002): the Passport is the
// home screen with the upcoming runs underneath; hash routes #/clubs/:id and
// #/runs/:id render the club and run detail pages. Discovery through the
// passport only — no separate club list on the passport page.

type Route = { name: "home" } | { name: "club"; id: string; fromRun?: string } | { name: "run"; id: string; fromClub?: string };

export function parsePassportRoute(hash: string): Route {
  const h = hash.replace(/^#\/?/, "");
  const clubMatch = h.match(/^clubs\/([A-Za-z0-9-]+)(?:\?from=runs\/([A-Za-z0-9-]+))?$/);
  if (clubMatch) return { name: "club", id: clubMatch[1], fromRun: clubMatch[2] };
  const runMatch = h.match(/^runs\/([A-Za-z0-9-]+)(?:\?from=clubs\/([A-Za-z0-9-]+))?$/);
  if (runMatch) return { name: "run", id: runMatch[1], fromClub: runMatch[2] };
  return { name: "home" };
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

function loadDemoStampDetails(clubId: string): { collectedAt: string; runTitle: string | null; runDate: string | null } | null {
  try {
    const details = JSON.parse(localStorage.getItem(DEMO_DETAILS_KEY) ?? "{}");
    const entry = details?.[clubId];
    if (!entry || typeof entry.collectedAt !== "string") return null;
    return { collectedAt: entry.collectedAt, runTitle: entry.runTitle ?? null, runDate: entry.runDate ?? null };
  } catch {
    return null;
  }
}

export default function PassportApp({ profile, onProfileChange, onLogout }: { profile: Me; onProfileChange: (p: Me) => void; onLogout: () => void }) {
  const [route, setRoute] = useState<Route>(() => parsePassportRoute(window.location.hash));
  const [passport, setPassport] = useState<PassportBody | null>(null);
  const [passportError, setPassportError] = useState<string | null>(null);
  // Public club list (names for the simulate dialog) and upcoming runs shown
  // underneath the passport on the home screen.
  const [clubs, setClubs] = useState<PublicClub[]>([]);
  const [runs, setRuns] = useState<PublicRun[]>([]);
  const [demoStamps, setDemoStamps] = useState<string[]>(() => loadDemoStamps());
  const [simulateOpen, setSimulateOpen] = useState(false);
  // Two-step simulate dialog: pick a club, then the run you joined.
  const [simulateClub, setSimulateClub] = useState<string | null>(null);
  // Club currently playing the collect "press" animation on its page, the
  // run chosen in the dialog, and the stamp that pulses on the passport grid
  // when the runner comes back.
  const [collecting, setCollecting] = useState<string | null>(null);
  const [collectRunTitle, setCollectRunTitle] = useState<string | null>(null);
  const [justCollected, setJustCollected] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Prototype toast: after a simulated collect, confirm on the passport once
  // the runner is back on it (the club page plays the press animation first).
  useEffect(() => {
    if (!justCollected || route.name !== "home") return;
    setToast("Stamp collected! Keep the good runs going.");
    const t = window.setTimeout(() => {
      setToast(null);
      setJustCollected(null);
    }, 3000);
    return () => window.clearTimeout(t);
  }, [justCollected, route]);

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
    setCollectRunTitle(run?.title ?? null);
    navigate(`#/clubs/${encodeURIComponent(clubId)}`);
  }

  const navigate = (hash: string) => {
    window.location.hash = hash;
  };
  const selectClub = (clubId: string) => navigate(`#/clubs/${encodeURIComponent(clubId)}`);

  if (route.name === "club")
    return (
      <>
        <SiteHeader />
        <ClubDetail
          clubId={route.id}
          fromRun={route.fromRun}
          collecting={collecting === route.id}
          onCollectDone={() => setCollecting(null)}
          collectRunTitle={collecting === route.id ? collectRunTitle : null}
          demoStamp={demoStamps.includes(route.id) ? loadDemoStampDetails(route.id) : null}
        />
      </>
    );
  if (route.name === "run")
    return (
      <>
        <SiteHeader />
        <RunDetail runId={route.id} fromClub={route.fromClub} isDemoStamped={(clubId) => demoStamps.includes(clubId)} />
      </>
    );

  return (
    <>
      <SiteHeader />
      <main>
      {passportError && <p role="alert">{passportError}</p>}

      {effectivePassport && (
        <PassportHome
          passport={effectivePassport}
          onSelectClub={selectClub}
          onSimulate={() => { setSimulateOpen(true); setSimulateClub(null); }}
          justCollected={justCollected}
        />
      )}
      {effectivePassport && runs.length > 0 && (
        <section aria-label="Upcoming runs" className="passport-runs">
          <div className="section-title">
            <div>
              <h2>Upcoming runs</h2>
              <p>Find a run and meet a new crew.</p>
            </div>
          </div>
          <RunsList runs={runs} />
        </section>
      )}
      {!passport && !passportError && <p>Loading your passport…</p>}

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
                        {r.title} · {runShortDate(r.date)}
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
