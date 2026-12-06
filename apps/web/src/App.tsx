import { useEffect, useState } from "react";
import ClubApp from "./club/ClubApp";
import DiscoveryApp, { parseDiscoveryRoute, type DiscoveryRoute } from "./discovery/DiscoveryApp";
import ProfileProgress from "./profile/ProfileProgress";
import { publicApi, runnerApi, type Edition, type Me } from "./lib/api";
import { authMessage, editionHeading, editionStatusLabel, editionStatusText, tagline } from "./lib/text";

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
  const [notice, setNotice] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [devMagicLink, setDevMagicLink] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A pending QR scan (ticket #5): /scan/<token> redirects here while logged
  // out as /?scan=<token>; the token rides through the magic-link login and
  // the stamp is applied right after.
  const [scanToken, setScanToken] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const auth = params.get("auth");
    if (auth) setNotice(authMessage(auth));
    const scan = params.get("scan");
    if (scan && /^[A-Za-z0-9_-]{1,128}$/.test(scan)) setScanToken(scan);
    // Clean the ?auth=... / ?scan=... params from the URL once read.
    if (auth || scan) window.history.replaceState(null, "", window.location.pathname);

    (async () => {
      // Current Edition + lifecycle status (ticket #9), public like the club list.
      publicApi
        .clubs()
        .then((body) => setEdition(body.edition))
        .catch(() => setEdition(null));
      try {
        const p = await runnerApi.me();
        setProfile(p);
        setDisplayName(p.displayName ?? "");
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

  async function saveDisplayName(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/me/display-name", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName }),
      });
      const body = (await res.json()) as { message?: string; displayName?: string };
      if (!res.ok) {
        setError(body.message ?? "Could not save the display name.");
        return;
      }
      setProfile((p) => (p ? { ...p, displayName: body.displayName ?? displayName } : p));
      setNotice("Display name saved.");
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
    setDisplayName("");
    setNotice("Logged out.");
    setView("login");
  }

  if (route.name !== "home") return <DiscoveryApp route={route} />;

  return (
    <main>
      <h1>rundex</h1>
      <p>{tagline()}</p>
      {edition && (
        <p data-edition-status={edition.status}>
          {editionHeading(edition)} · <strong>{editionStatusLabel(edition.status)}</strong>
        </p>
      )}
      {edition && <p role="status">{editionStatusText(edition.status)}</p>}
      <nav aria-label="Discovery">
        <a href="#/clubs">Run clubs</a> · <a href="#/runs">Upcoming runs</a>
      </nav>

      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}

      {view === "loading" && <p>Loading…</p>}

      {view === "login" && (
        <section aria-label="Log in">
          <h2>Log in as a Runner</h2>
          {sentTo ? (
            <div>
              <p role="status">
                Magic link sent to <strong>{sentTo}</strong> — check your inbox and click the link to log in.
                It is single-use and valid for ~15 minutes.
                {scanToken ? " Your scanned stamp will be collected right after you log in." : ""}
              </p>
              {devMagicLink && (
                <p>
                  Dev mode (no email API key): <a href={devMagicLink}>open your magic link</a>
                </p>
              )}
              <button onClick={() => { setSentTo(null); setDevMagicLink(null); }}>Use a different email</button>
            </div>
          ) : (
            <form onSubmit={requestMagicLink}>
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
              <button type="submit" disabled={busy}>
                {busy ? "Sending…" : "Send magic link"}
              </button>
            </form>
          )}
        </section>
      )}

      {view === "profile" && profile && (
        <section aria-label="Profile">
          <h2>Your profile</h2>
          <p>
            Runner <strong>{profile.displayName ?? profile.email}</strong>
          </p>
          <p>Email: {profile.email}</p>
          <form onSubmit={saveDisplayName}>
            <label htmlFor="displayName">Display name</label>
            <input
              id="displayName"
              type="text"
              maxLength={50}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="How other runners see you"
            />
            <button type="submit" disabled={busy}>
              Save display name
            </button>
          </form>
          <button onClick={logout} disabled={busy}>
            Log out
          </button>
          <ProfileProgress />
        </section>
      )}

      {view === "profile" && profile?.edition && (
        <section aria-label="Checklist">
          <h2>Your checklist — {profile.edition.city}</h2>
          <p data-edition-status={profile.edition.status}>
            Edition {editionStatusLabel(profile.edition.status)} ({profile.edition.startDate} – {profile.edition.endDate})
          </p>
          {profile.completed && <p role="status">Challenge complete — gotta run 'em all!</p>}
          {profile.edition.status === "ended" && <p role="status">This edition has ended — your checklist is locked.</p>}
          <ul aria-label="Stamp checklist of the current edition">
            {profile.checklist.map((entry) => (
              <li key={entry.clubId} data-collected={entry.collected ? "true" : "false"}>
                <strong>{entry.name}</strong> — {entry.collected ? "stamp collected" : "stamp missing"}
              </li>
            ))}
          </ul>
        </section>
      )}

      <ClubApp />
    </main>
  );
}
