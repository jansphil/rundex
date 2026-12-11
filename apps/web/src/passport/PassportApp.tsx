import { useEffect, useState } from "react";
import { passportApi, publicApi, type Me, type PassportBody, type PublicClub, type PublicRun } from "../lib/api";
import { PassportHome } from "./PassportHome";
import RunsTab, { RunsList } from "./RunsTab";
import CameraTab, { Celebration } from "./CameraTab";
import ClubDetail from "./ClubDetail";
import StampDetail from "./StampDetail";
import RunDetail from "./RunDetail";
import { ProfileView } from "./ProfileTab";
import { useTheme, type Theme } from "./theme";
import SiteHeader from "../SiteHeader";
import SiteFooter from "../SiteFooter";

// Runner-facing Passport app (spec issue #18, ADR-0002): the Passport is the
// home screen; tabs for Passport, Runs, Camera (raised center button) and
// Profile. Hash routes #/clubs/:id, #/stamps/:clubId and #/runs/:id render the
// club, stamp and run detail pages on top of the tab shell.

type Tab = "passport" | "runs" | "camera" | "profile";

type Route =
  | { name: "tabs"; tab: Tab }
  | { name: "club"; id: string }
  | { name: "stamp"; clubId: string }
  | { name: "run"; id: string };

export function parsePassportRoute(hash: string): Route {
  const h = hash.replace(/^#\/?/, "");
  const clubMatch = h.match(/^clubs\/([A-Za-z0-9-]+)$/);
  if (clubMatch) return { name: "club", id: clubMatch[1] };
  const stampMatch = h.match(/^stamps\/([A-Za-z0-9-]+)$/);
  if (stampMatch) return { name: "stamp", clubId: stampMatch[1] };
  const runMatch = h.match(/^runs\/([A-Za-z0-9-]+)$/);
  if (runMatch) return { name: "run", id: runMatch[1] };
  if (h === "runs" || h === "camera" || h === "profile") return { name: "tabs", tab: h };
  return { name: "tabs", tab: "passport" };
}

const THEME_CYCLE: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };

// Demo-only simulated stamp collection (prototype behavior): collected demo
// stamps live in this browser's localStorage and are merged over the API
// passport. The QR display page is gone, so collecting is simulated here.
const DEMO_STAMPS_KEY = "rundex-demo-stamps";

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
  const [theme, setTheme] = useTheme();
  // Public club list (names for the simulate dialog) and upcoming runs shown
  // underneath the passport on the home tab.
  const [clubs, setClubs] = useState<PublicClub[]>([]);
  const [runs, setRuns] = useState<PublicRun[]>([]);
  const [demoStamps, setDemoStamps] = useState<string[]>(() => loadDemoStamps());
  const [simulateOpen, setSimulateOpen] = useState(false);
  const [celebrated, setCelebrated] = useState<{ clubId: string; collected: number; total: number } | null>(null);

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

  function simulateCollect(clubId: string) {
    const already = effectivePassport?.clubs.find((c) => c.id === clubId)?.stamped ?? false;
    const next = already ? demoStamps : [...demoStamps, clubId];
    setDemoStamps(next);
    try {
      localStorage.setItem(DEMO_STAMPS_KEY, JSON.stringify(next));
    } catch {
      // storage unavailable — the demo stamp lives only in state
    }
    setSimulateOpen(false);
    if (effectivePassport) {
      setCelebrated({ clubId, collected: effectivePassport.collected + (already ? 0 : 1), total: effectivePassport.total });
    }
  }

  const navigate = (hash: string) => {
    window.location.hash = hash;
  };
  const selectClub = (clubId: string) => navigate(`#/clubs/${encodeURIComponent(clubId)}`);
  const showStamp = (clubId: string) => navigate(`#/stamps/${encodeURIComponent(clubId)}`);

  if (route.name === "club") return <><SiteHeader /><ClubDetail clubId={route.id} onShowStamp={showStamp} /></>;
  if (route.name === "stamp") return <><SiteHeader /><StampDetail clubId={route.clubId} /></>;
  if (route.name === "run") return <><SiteHeader /><RunDetail runId={route.id} /></>;

  const tab = route.tab;
  return (
    <>
      <SiteHeader />
      <main>
      {passportError && <p role="alert">{passportError}</p>}

      {tab === "passport" && effectivePassport && (
        <PassportHome passport={effectivePassport} onSelectClub={selectClub} onSimulate={() => setSimulateOpen(true)} />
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
      {tab === "runs" && <RunsTab onSelectClub={selectClub} />}
      {tab === "camera" && <CameraTab locked={passport?.locked ?? false} onShowStamp={showStamp} />}
      {tab === "profile" && (
        <ProfileView
          profile={profile}
          onProfileChange={onProfileChange}
          passport={passport}
          theme={theme}
          onCycleTheme={() => setTheme(THEME_CYCLE[theme])}
          onLogout={onLogout}
        />
      )}

      <nav aria-label="Tabs" className="tab-bar">
        <a href="#/" className={tab === "passport" ? "active" : ""} data-tab="passport">
          Passport
        </a>
        <a href="#/runs" className={tab === "runs" ? "active" : ""} data-tab="runs">
          Runs
        </a>
        <a href="#/camera" className={`camera-tab ${tab === "camera" ? "active" : ""}`} data-tab="camera" aria-label="Scan QR code">
          Scan
        </a>
        <a href="#/profile" className={tab === "profile" ? "active" : ""} data-tab="profile">
          Profile
        </a>
      </nav>

      {simulateOpen && effectivePassport && (
        <div className="dialog-back open" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setSimulateOpen(false); }}>
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
            <h2 id="dialog-title">Collect a stamp</h2>
            <p>This demo simulates scanning. Choose a club to collect its stamp.</p>
            <div>
              {effectivePassport.clubs
                .filter((c) => !c.stamped)
                .map((c) => {
                  const club = clubs.find((pc) => pc.id === c.id);
                  return (
                    <button key={c.id} type="button" className="choice" onClick={() => simulateCollect(c.id)}>
                      {club?.name ?? c.id}
                    </button>
                  );
                })}
              {effectivePassport.clubs.every((c) => c.stamped) && <p>You collected every stamp. Nice running!</p>}
            </div>
            <button type="button" className="close" onClick={() => setSimulateOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {celebrated && effectivePassport && (
        <Celebration
          result={{
            result: "stamped",
            stamp: { id: `demo-${celebrated.clubId}`, clubId: celebrated.clubId, runId: "", scannedAt: new Date().toISOString() },
            club: clubs.find((c) => c.id === celebrated.clubId) ?? { id: celebrated.clubId, name: celebrated.clubId, logoUrl: null },
            message: "Stamp collected! Keep the good runs going.",
            collected: celebrated.collected,
            total: celebrated.total,
          }}
          onDone={() => setCelebrated(null)}
        />
      )}
      </main>
      <SiteFooter />
    </>
  );
}
