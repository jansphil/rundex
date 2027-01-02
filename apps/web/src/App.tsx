import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { stampImpression } from "@rundex/domain";
import { StampShape } from "./passport/StampShape";
import DiscoveryApp, { ClubList, parseDiscoveryRoute, type DiscoveryRoute } from "./discovery/DiscoveryApp";
import PassportApp from "./passport/PassportApp";
import { publicApi, runnerApi, type Edition, type Me, type PublicClub } from "./lib/api";
import {
  completeEmailLinkSignIn,
  logoutEverywhere,
  sendEmailLink,
  signInWithGoogleAndExchange,
} from "./lib/authFlow";
import { firebaseErrorCode, isEmailSignInLink, storedSignInEmail } from "./lib/firebase";
import { useRallySteps } from "./lib/rallySteps";
import { useFaqGroups } from "./lib/faqItems";
import { authMessage, editionHeading, editionStatusLabel, editionStatusText, validateEmail } from "./lib/text";
import { useI18n } from "./i18n";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";

// Runner login/profile flow (ticket #3, Firebase Auth since ticket #73): sign
// in with Google or an email link, exchange the Firebase ID token once at
// POST /api/auth/session for the HttpOnly cookie session, see and set the
// display name, log out. The session persists on the device via the cookie.
// Run Club account + run management UI (ticket #4) lives in <ClubApp />.
// Edition lifecycle UI (ticket #9): the current Edition and its status
// (upcoming / active / locked) come from the API, as does the runner's
// per-edition checklist.

type RunnerProfile = Me;

type View = "loading" | "login" | "profile";

export default function App() {
  const { t, locale } = useI18n();
  const rallySteps = useRallySteps();

  // Signed-out club and run detail pages use hash routes.
  const [route, setRoute] = useState<DiscoveryRoute>(() => parseDiscoveryRoute(window.location.hash));
  useEffect(() => {
    const onHashChange = () => setRoute(parseDiscoveryRoute(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const [view, setView] = useState<View>("loading");
  const [profile, setProfile] = useState<RunnerProfile | null>(null);
  const [edition, setEdition] = useState<Edition | null>(null);
  // Club artwork for the welcome illustrations and Passport preview.
  const [welcomeClubs, setWelcomeClubs] = useState<PublicClub[] | null>(null);
  const [clubsLoadFailed, setClubsLoadFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const emailInput = useRef<HTMLInputElement>(null);
  const inboxHeading = useRef<HTMLHeadingElement>(null);
  // A pending QR scan (ticket #5): /scan/<token> redirects here while logged
  // out as /?scan=<token>; the token is held in state through the Firebase
  // sign-in round-trip (ticket #73) and the stamp is applied right after.
  const [scanToken, setScanToken] = useState<string | null>(null);
  const [collectedClubId, setCollectedClubId] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const scan = params.get("scan");
    if (scan && /^[A-Za-z0-9_-]{1,128}$/.test(scan)) setScanToken(scan);
    const collected = params.get("collected");
    if (collected) setCollectedClubId(collected);

    (async () => {
      // Current Edition + lifecycle status (ticket #9), public like the club list.
      publicApi
        .clubs()
        .then((body) => {
          setEdition(body.edition);
          setWelcomeClubs(body.clubs);
        })
        .catch(() => setClubsLoadFailed(true));

      // Returning from a Firebase email sign-in link (ticket #73): complete
      // sign-in, exchange the ID token for the cookie session, route as today.
      // The URL still carries the oobCode here — it is cleaned up afterwards.
      if (isEmailSignInLink(window.location.href)) {
        const returningEmail = storedSignInEmail() ?? window.prompt(t("auth.emailPrompt")) ?? "";
        if (returningEmail) {
          try {
            const p = await completeEmailLinkSignIn(returningEmail, window.location.href);
            setProfile(p);
            setView("profile");
          } catch (err) {
            setError(authMessage(firebaseErrorCode(err), locale));
            setView("login");
          }
        } else {
          setError(authMessage("auth/missing-email", locale));
          setView("login");
        }
        // Strip the Firebase auth params; a pending scan token lives in state.
        window.history.replaceState(null, "", window.location.pathname);
        return;
      }

      // Consume the scan result so a reload does not replay the animation.
      if (scan || collected) window.history.replaceState(null, "", window.location.pathname);

      try {
        const p = await runnerApi.me();
        setProfile(p);
        setView("profile");
      } catch {
        setView("login");
      }
    })();
  }, [locale]);

  useEffect(() => {
    if (view !== "login" || route.name !== "home") return;
    const hash = window.location.hash;
    if (hash === "#/clubs" || hash === "#clubs") {
      window.history.replaceState(null, "", "#meet-clubs");
    }
    if (window.location.hash === "#meet-clubs") {
      document.getElementById("meet-clubs")?.scrollIntoView();
    }
  }, [route, view]);

  // Logged in with a pending scan: go straight to /scan/<token> to collect it.
  useEffect(() => {
    if (view === "profile" && scanToken) {
      window.location.replace(`/scan/${encodeURIComponent(scanToken)}`);
    }
  }, [view, scanToken]);

  useEffect(() => {
    if (sentTo) inboxHeading.current?.focus();
  }, [sentTo]);

  // Email-link sign-in (ticket #73): Firebase sends the link; the continue
  // URL carries the pending scan token so the stamp survives the round-trip.
  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    // Localized inline validation instead of browser-native bubbles (critique F10).
    const problem = validateEmail(email);
    if (problem) {
      setFieldError(t(problem));
      setError(null);
      return;
    }
    const address = email.trim();
    setFieldError(null);
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await sendEmailLink(address, window.location.origin, scanToken);
      setSentTo(address);
    } catch (err) {
      setError(authMessage(firebaseErrorCode(err), locale));
    } finally {
      setBusy(false);
    }
  }

  // Google sign-in (ticket #73): popup → ID token → cookie session → route as
  // today; a pending scan token navigates to /scan/<token> via the effect above.
  async function signInGoogle() {
    setGoogleBusy(true);
    setNotice(null);
    setError(null);
    try {
      const p = await signInWithGoogleAndExchange();
      setProfile(p);
      setView("profile");
    } catch (err) {
      setError(authMessage(firebaseErrorCode(err), locale));
    } finally {
      setGoogleBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    try {
      // Both must happen (ticket #73): Firebase sign-out plus the D1 session
      // logout. Local state clears either way.
      await logoutEverywhere();
    } catch {
      // A failed D1 logout leaves the cookie — it surfaces on the next reload.
    } finally {
      setBusy(false);
    }
    setProfile(null);
    setCollectedClubId(null);
    setNotice(t("auth.loggedOut"));
    setView("login");
  }

  function changeEmail() {
    setSentTo(null);
    window.requestAnimationFrame(() => emailInput.current?.focus());
  }

  // Last-call CTA: scroll to the form (CSS smooth scroll, reduced-motion aware)
  // and put the cursor in the email field (critique F4).
  function focusSignup(e: React.MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    document.getElementById("passport-sign-in")?.scrollIntoView();
    emailInput.current?.focus({ preventScroll: true });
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

  const previewSlots = Array.from({ length: 4 }, (_, index) => welcomeClubs?.[index]);
  const previewCollected = Math.min(2, welcomeClubs?.length ?? 0);
  const exampleClubName = "Laufclub Rheinufer";
  const exampleClub = welcomeClubs?.find((club) => club.name === exampleClubName);
  const previewStamp = (club: PublicClub | undefined, index: number) => (
    <li className="stamp" key={club?.id ?? index}>
      <StampShape
        artwork={club?.stampUrl ?? club?.logoUrl ?? null}
        impression={club && index < previewCollected ? stampImpression(club.name, "welcome-preview") : undefined}
        passportIndex={index}
      />
    </li>
  );

  return (
    <>
      <SiteHeader />
      <main className="welcome-main" id="main-content" tabIndex={-1}>
      {view === "loading" && <p>{t("common.loading")}</p>}

      {view === "login" && (
        <>
      <section className="welcome-hero bleed" id="top" aria-label={t("welcome.welcomeLabel")}>
        <div className="welcome-hero-copy">
          <h1>
            {t("welcome.heroTitle")}
            <br />
            <em>{t("welcome.heroTitleEm")}</em>
          </h1>
          <p className="hero-lede">{t("welcome.heroLede")}</p>
          {edition && (
            <div className="hero-edition" data-edition-status={edition.status}>
              <p>{editionHeading(edition, locale)} · <strong>{editionStatusLabel(edition.status, locale)}</strong></p>
              {edition.status === "upcoming" && welcomeClubs && (
                <p>{t("welcome.editionEarlySignup", { count: welcomeClubs.length })}</p>
              )}
              {edition.status === "ended" && <p>{editionStatusText(edition.status, locale)}</p>}
            </div>
          )}
          <div className="signup" id="passport-sign-in" tabIndex={-1}>
            {sentTo ? (
              <section className="signup-inbox" aria-labelledby="signup-inbox-heading">
                <h2
                  id="signup-inbox-heading"
                  ref={inboxHeading}
                  tabIndex={-1}
                  aria-describedby="signup-inbox-details"
                >
                  {t("auth.checkInbox")}
                </h2>
                <p id="signup-inbox-details">
                  {t("auth.checkInboxDetails", { email: sentTo })}
                  {scanToken ? t("auth.scanCollectedNote") : ""}
                </p>
                <p>{t("auth.spamHint")}</p>
                <button className="signup-link" type="button" onClick={changeEmail}>{t("auth.differentEmail")}</button>
              </section>
            ) : (
              <>
                <button
                  type="button"
                  className="signup-google"
                  onClick={signInGoogle}
                  disabled={busy || googleBusy}
                >
                  {googleBusy ? t("auth.signingIn") : t("auth.signInWithGoogle")}
                </button>
                <p className="signup-divider">{t("auth.orDivider")}</p>
                <form onSubmit={sendLink} aria-label={t("welcome.openPassportLabel")} noValidate>
                  {notice && <p className="signup-feedback" role="status">{notice}</p>}
                  <label htmlFor="email">{t("auth.emailLabel")}</label>
                  <p className="signup-hint" id="signup-help">
                    {scanToken
                      ? t("auth.emailHintWithScan")
                      : t("auth.emailHintDefault")}
                  </p>
                  <div className="input-row">
                    <input
                      ref={emailInput}
                      id="email"
                      type="email"
                      autoComplete="email"
                      aria-describedby={fieldError ? "signup-help signup-error" : "signup-help"}
                      aria-invalid={fieldError ? true : undefined}
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setFieldError(null);
                      }}
                      placeholder="you@example.com"
                    />
                    <button type="submit" disabled={busy || googleBusy}>
                      {busy ? t("auth.sendingEmail") : t("welcome.signUpCta")}
                    </button>
                  </div>
                  {fieldError && <p className="signup-feedback" role="alert" id="signup-error">{fieldError}</p>}
                  {error && <p className="signup-feedback" role="alert">{error}</p>}
                  <p className="signup-reassurance">{t("auth.signupReassurance")}</p>
                </form>
              </>
            )}
          </div>
        </div>
        <div className="welcome-passport-preview" role="img" aria-label={t("welcome.examplePassportLabel")}>
          <div className="passport preview-passport-paper">
            <div className="passport-top">
              <p className="preview-passport-label">{t("welcome.passportPreview")}</p>
              <p className="rally-dates">{edition ? editionHeading(edition, locale) : t("welcome.runClubRally")}</p>
            </div>
            <div className="progress-row">
              <div className="progress"><i style={{ width: `${previewCollected * 25}%` }} /></div>
              <span className="progress-count"><strong>{previewCollected}/4</strong></span>
            </div>
            <ul className="stamps preview-passport-stamps">{previewSlots.map(previewStamp)}</ul>
          </div>
        </div>
      </section>

      <section className="how-section" id="how" aria-labelledby="how-heading">
        <h2 id="how-heading">{t("welcome.howItWorks")}</h2>
        <div className="how-steps">
          <article className="how-step">
            <div className="step-number">01</div>
            <div className="how-step-copy">
              <h3>{rallySteps[0].title}</h3>
              <p>{rallySteps[0].description}</p>
            </div>
            <div className="how-app-example">
              <div className="run-row how-example-run" aria-hidden="true">
                <span className="run-date"><span>MAR</span><strong>06</strong></span>
                <div className="run-body">
                  <h3>{t("welcome.exampleRunTitle")}</h3>
                  <span className="run-host">{exampleClubName}</span>
                  <p className="run-details">{t("welcome.exampleRunDetails")}</p>
                </div>
              </div>
            </div>
          </article>
          <article className="how-step">
            <div className="step-number">02</div>
            <div className="how-step-copy">
              <h3>{rallySteps[1].title}</h3>
              <p>{rallySteps[1].description}</p>
            </div>
            <div className="how-app-example">
              <div className="run-meeting how-example-meeting" aria-hidden="true">
                <strong>{t("welcome.exampleMeetingPoint")}</strong>
                <p>{t("welcome.exampleMeetingLabel")}</p>
                <p className="run-address">{t("welcome.exampleMeetingAddress")}</p>
              </div>
            </div>
          </article>
          <article className="how-step">
            <div className="step-number">03</div>
            <div className="how-step-copy">
              <h3>{rallySteps[2].title}</h3>
              <p>{rallySteps[2].description}</p>
            </div>
            <div className="how-app-example">
              <div className="rundex-memento how-example-memento" aria-hidden="true">
                <div className="rundex-memento-mark">
                  <StampShape
                    artwork={exampleClub?.stampUrl ?? exampleClub?.logoUrl ?? null}
                    impression={stampImpression(exampleClubName, "welcome-preview")}
                  />
                </div>
                <div className="rundex-memento-copy">
                  <strong>{t("welcome.exampleMementoTitle")}</strong>
                  <p>{t("welcome.exampleMementoCollected")}</p>
                </div>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section className="welcome-clubs bleed" id="meet-clubs" aria-labelledby="meet-clubs-heading" tabIndex={-1}>
        <h2 id="meet-clubs-heading">{t("welcome.meetClubs")}</h2>
        {clubsLoadFailed ? <p role="alert">{t("welcome.clubsLoadFailed")}</p> : null}
        {!welcomeClubs && !clubsLoadFailed ? <p role="status">{t("welcome.loadingClubs")}</p> : null}
        {welcomeClubs && <WelcomeClubCarousel clubs={welcomeClubs} />}
      </section>

      <FaqSection />

      <section className="last-call bleed" aria-label={t("welcome.getStartedLabel")}>
        <h2>{t("welcome.lastCallTitle")}</h2>
        <p>{t("welcome.lastCallText")}</p>
        <a href="#passport-sign-in" onClick={focusSignup}>{t("welcome.signUpCta")}</a>
      </section>

        </>
      )}
      </main>
      <SiteFooter />
    </>
  );
}

// Manual scroll only — no auto-advance, no buttons. The loop copies plus the
// recenter logic below let the viewer scroll indefinitely in either direction.
function WelcomeClubCarousel({ clubs }: { clubs: PublicClub[] }) {
  const { t } = useI18n();
  const viewport = useRef<HTMLDivElement>(null);
  const [loop, setLoop] = useState(false);

  useLayoutEffect(() => {
    const element = viewport.current;
    const originals = element?.querySelectorAll<HTMLLIElement>('[data-club-copy="0"]');
    if (!element || !originals?.length) return;
    const first = originals[0];
    const last = originals[originals.length - 1];
    const deckWidth = () => last.getBoundingClientRect().right - first.getBoundingClientRect().left;
    const resize = new ResizeObserver(measure);
    let settleTimer: number | undefined;

    function measure() {
      if (!element) return;
      setLoop(deckWidth() > element.clientWidth + 1);
    }

    function recenter() {
      if (!element) return;
      const copy = element.querySelector<HTMLElement>('[data-club-copy="-1"]');
      if (!copy) return;
      const cycle = first.getBoundingClientRect().left - copy.getBoundingClientRect().left;
      if (cycle <= 0) return;
      const position = element.scrollLeft;
      if (position < cycle - 1 || position >= 2 * cycle - 1) {
        const offset = ((position % cycle) + cycle) % cycle;
        element.scrollTo({ left: cycle + (cycle - offset < 1 ? 0 : offset), behavior: "instant" });
      }
    }

    function scrollSettled() {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(recenter, 120);
    }

    measure();
    if (loop) recenter();
    resize.observe(element);
    resize.observe(first);
    element.addEventListener("scroll", scrollSettled, { passive: true });

    return () => {
      resize.disconnect();
      window.clearTimeout(settleTimer);
      element.removeEventListener("scroll", scrollSettled);
    };
  }, [clubs.length, loop]);

  if (clubs.length === 0) return <ClubList clubs={clubs} />;

  return (
    <div className="club-carousel">
      <div className={loop ? "club-carousel-track has-overflow" : "club-carousel-track"}>
        <div
          ref={viewport}
          className="club-carousel-viewport"
          role="group"
          aria-label={t("welcome.clubCarouselLabel")}
          tabIndex={loop ? 0 : undefined}
        >
          <ClubList clubs={clubs} loop={loop} />
        </div>
      </div>
    </div>
  );
}

/** FAQ accordion on the welcome page — native <details>, no JavaScript. */
export function FaqSection() {
  const { t } = useI18n();
  const faqGroups = useFaqGroups();
  return (
    <section className="faq-section" id="faq" aria-labelledby="faq-heading">
      <h2 id="faq-heading">{t("faq.title")}</h2>
      {faqGroups.map((group) => (
        <div className="faq-group" key={group.label} role="group" aria-label={group.label}>
          <h3 className="faq-group-label">{group.label}</h3>
          <div className="faq-list">
            {group.items.map((item) => (
              <details key={item.question} className="faq-item">
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
