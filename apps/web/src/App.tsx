import { useEffect, useState } from "react";
import ClubApp from "./club/ClubApp";
import DiscoveryApp, { parseDiscoveryRoute, type DiscoveryRoute } from "./discovery/DiscoveryApp";
import PassportApp from "./passport/PassportApp";
import { publicApi, runnerApi, type Edition, type Me } from "./lib/api";
import { authMessage, editionHeading, editionStatusLabel, editionStatusText } from "./lib/text";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";

// Runner login/profile flow (ticket #3): request an email magic link, land
// back via the verify redirect with a session cookie, see and set the
// display name, log out. The session persists on the device via the cookie.
// Run Club account + run management UI (ticket #4) lives in <ClubApp />.
// Edition lifecycle UI (ticket #9): the current Edition and its status
// (upcoming / active / locked) come from the API, as does the runner's
// per-edition checklist.

type RunnerProfile = Me;

type View = "loading" | "login" | "profile";

export default function App() {
  // Public discovery pages (ticket #6) are hash-routed: #/clubs, #/runs,
  // #/runs/:id render full-page; anything else is the home view below.
  const [route, setRoute] = useState<DiscoveryRoute>(() => parseDiscoveryRoute(window.location.hash));
  useEffect(() => {
    const onHashChange = () => setRoute(parseDiscoveryRoute(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const [view, setView] = useState<View>("loading");
  const [profile, setProfile] = useState<RunnerProfile | null>(null);
  const [edition, setEdition] = useState<Edition | null>(null);
  // Club logos for the landing page's passport-preview artwork.
  const [clubLogos, setClubLogos] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [devMagicLink, setDevMagicLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A pending QR scan (ticket #5): /scan/<token> redirects here while logged
  // out as /?scan=<token>; the token rides through the magic-link login and
  // the stamp is applied right after.
  const [scanToken, setScanToken] = useState<string | null>(null);
  const [collectedClubId, setCollectedClubId] = useState<string | null>(null);

  // Prototype welcome.js: subtle scroll-drift parallax on the hero and step
  // artwork via --drift/--turn CSS variables (skipped for reduced motion).
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const scenes = Array.from(document.querySelectorAll<HTMLElement>(".hero-art, .step-art, .last-stamps"));
    let ticking = false;
    const update = () => {
      ticking = false;
      const height = window.innerHeight;
      for (const scene of scenes) {
        const rect = scene.getBoundingClientRect();
        const progress = Math.max(-1, Math.min(1, (height / 2 - (rect.top + rect.height / 2)) / (height / 2)));
        scene.style.setProperty("--drift", `${(progress * 18).toFixed(1)}px`);
        scene.style.setProperty("--turn", `${(progress * 3).toFixed(2)}deg`);
      }
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [view]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const auth = params.get("auth");
    if (auth) setNotice(authMessage(auth));
    const scan = params.get("scan");
    if (scan && /^[A-Za-z0-9_-]{1,128}$/.test(scan)) setScanToken(scan);
    const collected = params.get("collected");
    if (collected) setCollectedClubId(collected);
    // Consume the scan result so a reload does not replay the animation.
    if (auth || scan || collected) window.history.replaceState(null, "", window.location.pathname);

    (async () => {
      // Current Edition + lifecycle status (ticket #9), public like the club list.
      publicApi
        .clubs()
        .then((body) => {
          setEdition(body.edition);
          setClubLogos(body.clubs.map((c) => c.logoUrl).filter((u): u is string => !!u));
        })
        .catch(() => setEdition(null));
      try {
        const p = await runnerApi.me();
        setProfile(p);
        setView("profile");
      } catch {
        setView("login");
      }
    })();
  }, []);

  // Logged in with a pending scan: go straight to /scan/<token> to collect it.
  useEffect(() => {
    if (view === "profile" && scanToken) {
      window.location.replace(`/scan/${encodeURIComponent(scanToken)}`);
    }
  }, [view, scanToken]);

  async function requestMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setDevMagicLink(null);
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(scanToken ? { email, scan: scanToken } : { email }),
      });
      const body = (await res.json()) as { message?: string; devMagicLink?: string };
      if (!res.ok) {
        setError(body.message ?? "Could not request a magic link.");
        return;
      }
      setSentTo(email);
      // Dev only: no email API key configured, the worker logs the link and returns it.
      setDevMagicLink(body.devMagicLink ?? null);
    } catch {
      setError("Network error — try again.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setBusy(false);
    }
    setProfile(null);
    setCollectedClubId(null);
    setNotice("Logged out.");
    setView("login");
  }

  // Logged in: the runner-facing Passport app (spec issue #18) owns every
  // route — Passport home, Runs/Camera/Profile tabs, club and stamp detail.
  if (view === "profile" && profile) {
    return (
      <>
        <SiteHeader />
        <PassportApp collectedClubId={collectedClubId} />
        <SiteFooter onLogout={logout} />
      </>
    );
  }

  if (route.name !== "home") return <DiscoveryApp route={route} />;

  // Rally date line for the hero, e.g. "MARCH 1 — 31 ✳ THE RUN CLUB RALLY".
  const rallyDate = edition
    ? `${edition.startDate.slice(8, 10).replace(/^0/, "")} — ${edition.endDate.slice(8, 10).replace(/^0/, "")}`
    : null;

  return (
    <>
      <SiteHeader />
      <main>
      {view === "loading" && <p>Loading…</p>}

      {view === "login" && (
        <>
      <section className="welcome-hero bleed" id="top" aria-label="Welcome">
        <div className="welcome-hero-copy">
          <h1>
            Gotta run
            <br />
            <em>’em all.</em>
          </h1>
          <p className="hero-lede">More clubs. More miles. More stories for your passport.</p>
          <p className="hero-intro">
            Explore the city with local run clubs and collect a stamp from every crew you run with.
          </p>
          {rallyDate && (
            <p className="hero-date">
              MARCH {rallyDate} <span aria-hidden="true">✳</span> THE RUN CLUB RALLY
            </p>
          )}
          {sentTo ? (
            <div className="signup">
              <p role="status">
                Magic link sent to <strong>{sentTo}</strong> — check your inbox and click the link to open your passport.
                It is single-use and valid for ~15 minutes.
                {scanToken ? " Your scanned stamp will be collected right after you log in." : ""}
              </p>
              {devMagicLink && (
                <p>
                  Dev mode (no email API key): <a href={devMagicLink}>open your magic link</a>
                </p>
              )}
              <p>
                <button type="button" onClick={() => { setSentTo(null); setDevMagicLink(null); }}>
                  Use a different email
                </button>
              </p>
            </div>
          ) : (
            <form className="signup" onSubmit={requestMagicLink} aria-label="Open your passport">
              <label htmlFor="email">Your email address</label>
              <div className="input-row">
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
                <button type="submit" disabled={busy}>
                  {busy ? "Sending…" : <>Open my passport <span aria-hidden="true">↗</span></>}
                </button>
              </div>
              {error && <p role="alert">{error}</p>}
            </form>
          )}
        </div>
        <div className="hero-art" aria-label="A preview of a passport with run club stamps">
          <div className="passport-preview">
            <div className="preview-top">
              <span>
                RUNDEX
                <br />
                RUN CLUB RALLY
              </span>
              <span>
                01 — 31
                <br />
                MAR
              </span>
            </div>
            <p className="preview-title">
              A little
              <br />
              proof you
              <br />
              were here.
            </p>
            <div className="preview-line">YOUR CITY. YOUR CREWS. YOUR STAMPS.</div>
            {["s1", "s2", "s3", "s4"].map((cls, i) =>
              clubLogos[i] ? (
                <div key={cls} className={`preview-stamp ${cls}`}>
                  <img src={clubLogos[i]} alt="" />
                </div>
              ) : null
            )}
            <div className="preview-bottom">
              <span>THE RUN CLUB RALLY ✳ RUNDEX</span>
            </div>
          </div>
          <div className="art-caption">
            A PASSPORT FULL OF
            <br />
            GOOD RUNS <span aria-hidden="true">↗</span>
          </div>
        </div>
      </section>

      {notice && <p role="status">{notice}</p>}
      {edition && (
        <p data-edition-status={edition.status}>
          {editionHeading(edition)} · <strong>{editionStatusLabel(edition.status)}</strong>
        </p>
      )}
      {edition && <p role="status">{editionStatusText(edition.status)}</p>}

      <section className="welcome-intro" aria-label="About the rally">
        <div className="intro-heading">
          <h2>
            One city.
            <br />
            Many ways
            <br />
            to run.
          </h2>
          <span className="intro-flower" aria-hidden="true">✳</span>
        </div>
        <div className="intro-copy">
          <p>The best way to get to know a city? Run it together.</p>
          <p>Discover different crews, show up for a run, and fill your Rundex with their stamps.</p>
          <a className="text-link" href="#how">
            Here's how it works <span aria-hidden="true">↓</span>
          </a>
        </div>
      </section>

      <section className="how-section" id="how" aria-label="How it works">
        <div className="how-heading">
          <h2>
            Three steps.
            <br />
            One great story.
          </h2>
          <p>Your next favorite run club is out there.</p>
        </div>
        <div className="how-steps">
          <article className="how-step">
            <div className="step-number">01</div>
            <div className="how-step-copy">
              <h3>Find your run.</h3>
              <p>Browse upcoming runs in your passport. Pick a time, pace, and crew that feel right for you.</p>
            </div>
            <div className="step-art run-art" aria-hidden="true">
              <div className="mini-date">
                MAR<strong>12</strong>
              </div>
              <div className="mini-run">
                <strong>Easy Miles Crew</strong>
                <span>Thursday · 7:00 PM</span>
                <span>5 km · Easy pace</span>
              </div>
              <span className="mini-arrow">↗</span>
            </div>
          </article>
          <article className="how-step">
            <div className="step-number">02</div>
            <div className="how-step-copy">
              <h3>Show up &amp; run.</h3>
              <p>Head to the meeting point, meet the crew, and enjoy the miles together. Every club has its own rhythm.</p>
            </div>
            <div className="step-art miles-art" aria-hidden="true">
              <span>
                GOOD
                <br />
                RUNS
                <br />
                TOGETHER
              </span>
              <div className="miles-seal">
                RUN
                <br />
                WITH
                <br />
                US <b>✳</b>
              </div>
            </div>
          </article>
          <article className="how-step">
            <div className="step-number">03</div>
            <div className="how-step-copy">
              <h3>Get that stamp.</h3>
              <p>At the run club, scan their QR code to collect their stamp. Every new crew adds another mark to your passport.</p>
            </div>
            <div className="step-art collect-art" aria-hidden="true">
              <div className="collect-stamp">{clubLogos[1] ? <img src={clubLogos[1]} alt="" /> : null}</div>
              <span>
                ONE MORE
                <br />
                FOR THE
                <br />
                COLLECTION.
              </span>
            </div>
          </article>
        </div>
      </section>

      <section className="last-call" aria-label="Get started">
        <div>
          <h2>
            Ready to make
            <br />
            some tracks?
          </h2>
          <p>Every club in the city, one passport. Let's see where your next run takes you.</p>
          <a href="#top">Open my passport <span aria-hidden="true">↗</span></a>
        </div>
        <div className="last-stamps" aria-hidden="true">
          {[0, 1, 2].map((i) =>
            clubLogos[i] ? (
              <div key={i}>
                <img src={clubLogos[i]} alt="" />
              </div>
            ) : null
          )}
        </div>
      </section>

      <ClubApp />
        </>
      )}
      </main>
      <SiteFooter />
    </>
  );
}
