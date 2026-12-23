import { useCallback, useEffect, useState } from "react";
import { passportApi, publicApi, type PassportBody, type PublicClub, type PublicRun } from "../lib/api";
import { runShortDate } from "../lib/text";
import { useI18n } from "../i18n";
import { PassportHome } from "./PassportHome";
import { RunsList } from "../RunRow";
import ClubDetail from "./ClubDetail";
import RunDetail from "./RunDetail";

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

export default function PassportApp({ collectedClubId }: { collectedClubId: string | null }) {
  const { t, locale } = useI18n();
  const [route, setRoute] = useState<Route>(() => parsePassportRoute(window.location.hash));
  const [passport, setPassport] = useState<PassportBody | null>(null);
  const [passportError, setPassportError] = useState<string | null>(null);
  // Public club list (names for the simulate dialog) and upcoming runs shown
  // underneath the passport on the home screen.
  const [clubs, setClubs] = useState<PublicClub[]>([]);
  const [runs, setRuns] = useState<PublicRun[] | null>(null);
  const [runsLoadFailed, setRunsLoadFailed] = useState(false);
  const [demoStamps, setDemoStamps] = useState<string[]>(() => loadDemoStamps());
  const [simulateOpen, setSimulateOpen] = useState(false);
  // Two-step simulate dialog: pick a club, then the run you joined.
  const [simulateClub, setSimulateClub] = useState<string | null>(null);
  const [justCollected, setJustCollected] = useState<string | null>(null);

  useEffect(() => {
    if (!justCollected) return;
    const timeout = window.setTimeout(() => setJustCollected(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [justCollected]);

  useEffect(() => {
    const onHashChange = () => {
      const next = parsePassportRoute(window.location.hash);
      if (next.name !== "home") setJustCollected(null);
      setRoute(next);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    let active = true;
    passportApi.passport().then((result) => {
      if (!active) return;
      setPassport(result);
      if (collectedClubId && result.clubs.some((club) => club.id === collectedClubId && club.stamped)) {
        setJustCollected(collectedClubId);
      }
    }).catch(() => {
      if (active) setPassportError(t("passport.loadError"));
    });
    return () => { active = false; };
  }, [collectedClubId, t]);

  useEffect(() => {
    publicApi.clubs().then((body) => setClubs(body.clubs)).catch(() => undefined);
    publicApi.runs().then((body) => setRuns(body.runs)).catch(() => setRunsLoadFailed(true));
  }, []);

  const demoImpressionForClub = useCallback((clubId: string) => (
    demoStamps.includes(clubId) ? passport?.clubs.find((club) => club.id === clubId)?.impression : undefined
  ), [demoStamps, passport]);

  const demoStampForClub = (clubId: string) => demoStamps.includes(clubId) ? loadDemoStampDetails(clubId) : null;

  // Passport with demo-collected stamps merged in.
  const effectivePassport: PassportBody | null = passport
    ? {
        ...passport,
        clubs: passport.clubs.map((c) => ({ ...c, stamped: c.stamped || demoStamps.includes(c.id) })),
        collected: passport.clubs.filter((c) => c.stamped || demoStamps.includes(c.id)).length,
      }
    : null;

  // The simulated award stays local. Both entry points celebrate on the passport.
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
    if (!already) setJustCollected(clubId);
  }

  const navigate = (hash: string) => {
    window.location.hash = hash;
  };
  const selectClub = (clubId: string) => navigate(`#/clubs/${encodeURIComponent(clubId)}`);

  if (route.name === "club")
    return (
      <ClubDetail
        clubId={route.id}
        fromRun={route.fromRun}
        passportIndex={passport?.clubs.findIndex((club) => club.id === route.id)}
        demoStamp={demoStampForClub(route.id)}
        demoImpression={demoImpressionForClub(route.id)}
      />
    );
  if (route.name === "run")
    return (
      <RunDetail
        runId={route.id}
        fromClub={route.fromClub}
        demoImpressionForClub={demoImpressionForClub}
        demoStampForClub={demoStampForClub}
        passportClubs={passport?.clubs}
      />
    );

  return (
    <main id="main-content" tabIndex={-1}>
      {passportError && <p role="alert">{passportError}</p>}

      {effectivePassport && (
        <PassportHome
          passport={effectivePassport}
          onSelectClub={selectClub}
          onSimulate={() => { setSimulateOpen(true); setSimulateClub(null); }}
          justCollected={justCollected}
        />
      )}
      {effectivePassport && (
        <section aria-label={t("passport.upcomingRunsLabel")} className="passport-runs">
          <div className="section-title">
            <div>
              <h2>{t("passport.upcomingRuns")}</h2>
              {!!runs?.length && <p>{t("passport.upcomingRunsSubtitle")}</p>}
            </div>
          </div>
          {runs && <RunsList runs={runs} />}
          {!runs && !runsLoadFailed && <p role="status">{t("passport.loadingRuns")}</p>}
          {runsLoadFailed && <p role="alert">{t("passport.runsLoadFailed")}</p>}
        </section>
      )}
      {!passport && !passportError && <p>{t("passport.loading")}</p>}

      {simulateOpen && effectivePassport && (
        <div className="dialog-back open" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) { setSimulateOpen(false); setSimulateClub(null); } }}>
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
            {!simulateClub ? (
              <>
                <h2 id="dialog-title">{t("passport.collectStampTitle")}</h2>
                <p>{t("passport.collectStampDemo")}</p>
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
                  {effectivePassport.clubs.every((c) => c.stamped) && <p>{t("passport.allStampsCollected")}</p>}
                </div>
              </>
            ) : (
              <>
                <h2 id="dialog-title">{t("passport.whichRunTitle")}</h2>
                <p>{t("passport.whichRunDetails", { clubName: clubs.find((c) => c.id === simulateClub)?.name ?? "" })}</p>
                <div>
                  {runs
                    ?.filter((r) => r.clubId === simulateClub)
                    .map((r) => (
                      <button key={r.id} type="button" className="choice" onClick={() => simulateCollect(simulateClub, r)}>
                        {r.title} · {runShortDate(r.date, locale)}
                      </button>
                    ))}
                  <button type="button" className="choice" onClick={() => simulateCollect(simulateClub, null)}>
                    {t("passport.noSpecificRun")}
                  </button>
                </div>
              </>
            )}
            <button type="button" className="close" onClick={() => { setSimulateOpen(false); setSimulateClub(null); }}>
              {t("common.cancel")}
            </button>
          </div>
        </div>
      )}
      <div className={justCollected ? "toast show" : "toast"} role="status">
        {justCollected && t("passport.stampCollectedToast")}
      </div>
    </main>
  );
}
