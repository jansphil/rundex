import { useEffect, useState } from "react";
import { clubApi, type Club } from "../lib/api";
import SiteFooter from "../SiteFooter";
import SiteHeader from "../SiteHeader";
import ClubApp from "./ClubApp";

// Club workspace page shell for /club-workspace: owns the club session so the
// footer can offer Log out (same pattern as the runner app in App.tsx), and
// renders the header / main / footer layout around <ClubApp />.
export default function ClubWorkspace() {
  const [club, setClub] = useState<Club | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    clubApi
      .me()
      .then((body) => setClub(body.club))
      .catch(() => setClub(null))
      .finally(() => setLoading(false));
  }, []);

  const onLogout = async () => {
    await clubApi.logout();
    setClub(null);
    setError(null);
    // Drop any #new / #edit/<id> page so the next login starts at the list.
    window.history.replaceState(null, "", window.location.pathname);
  };

  return (
    <>
      <SiteHeader />
      <main id="main-content" tabIndex={-1}>
        <ClubApp club={club} loading={loading} error={error} setError={setError} onLogin={setClub} />
      </main>
      <SiteFooter onLogout={club ? onLogout : undefined} />
    </>
  );
}
