import { useState } from "react";
import type { Me, PassportBody } from "../lib/api";
import { sharePassport } from "./share";
import { themeLabel, type Theme } from "./theme";

// Profile tab (spec issue #18, user stories 18–20): name, email, a Share
// passport action, logout, and the dark/light mode toggle (follows the system
// theme unless overridden).

export function ProfileView({
  profile,
  onProfileChange,
  passport,
  theme,
  onCycleTheme,
  onLogout,
}: {
  profile: Me;
  onProfileChange: (profile: Me) => void;
  passport: PassportBody | null;
  theme: Theme;
  onCycleTheme: () => void;
  onLogout: () => void;
}) {
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState(profile.displayName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function share() {
    if (!passport) return;
    setSharing(true);
    setShareError(null);
    try {
      await sharePassport(passport, profile.displayName ?? profile.email);
    } catch {
      setShareError("Could not create the passport image.");
    } finally {
      setSharing(false);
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
      onProfileChange({ ...profile, displayName: body.displayName ?? displayName });
    } catch {
      setError("Network error — try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Profile">
      <h2>Profile</h2>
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
          placeholder="Your name on the shared passport"
        />
        <button type="submit" disabled={busy}>
          Save display name
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={() => void share()} disabled={sharing || !passport}>
        {sharing ? "Preparing…" : "Share passport"}
      </button>
      {shareError && <p role="alert">{shareError}</p>}
      <p>
        <button type="button" onClick={onCycleTheme} aria-label="Toggle dark/light mode">
          Theme: {themeLabel(theme)}
        </button>
      </p>
      <button type="button" onClick={onLogout}>
        Log out
      </button>
    </section>
  );
}
