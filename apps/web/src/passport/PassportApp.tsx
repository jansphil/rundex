import { useEffect, useState } from "react";
import { passportApi, type Me, type PassportBody } from "../lib/api";
import { PassportHome } from "./PassportHome";
import RunsTab from "./RunsTab";
import CameraTab from "./CameraTab";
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

export default function PassportApp({ profile, onProfileChange, onLogout }: { profile: Me; onProfileChange: (p: Me) => void; onLogout: () => void }) {
  const [route, setRoute] = useState<Route>(() => parsePassportRoute(window.location.hash));
  const [passport, setPassport] = useState<PassportBody | null>(null);
  const [passportError, setPassportError] = useState<string | null>(null);
  const [theme, setTheme] = useTheme();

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
  }, []);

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

      {tab === "passport" && passport && <PassportHome passport={passport} onSelectClub={selectClub} />}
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
      </main>
      <SiteFooter />
    </>
  );
}
