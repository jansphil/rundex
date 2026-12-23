import { useEffect, useState } from "react";
import { passportApi, publicApi, type ClubDetail, type PublicClub, type PublicRun } from "../lib/api";
import { useI18n } from "../i18n";
import SiteHeader from "../SiteHeader";
import SiteFooter from "../SiteFooter";
import { Chevron } from "../RunRow";
import { clubDescription } from "../lib/text";
import { ClubDetailView } from "../ClubDetailView";
import { RunDetailView } from "../RunDetailView";

// Signed-out club and run detail routes. The club directory lives on the welcome page.
// Club and run detail pages share the same presentational components as the
// logged-in passport app (src/ClubDetailView.tsx, src/RunDetailView.tsx).
// Hash routes carry ?from= context for bidirectional back navigation, same
// pattern as the passport app: #/runs/:id?from=clubs/:clubId and
// #/clubs/:id?from=runs/:runId.
export type DiscoveryRoute =
  | { name: "club"; id: string; fromRun?: string }
  | { name: "run"; id: string; fromClub?: string }
  | { name: "home" };

export function parseDiscoveryRoute(hash: string): DiscoveryRoute {
  const h = hash.replace(/^#\/?/, "");
  const clubMatch = h.match(/^clubs\/([A-Za-z0-9-]+)(?:\?from=runs\/([A-Za-z0-9-]+))?$/);
  if (clubMatch) return { name: "club", id: clubMatch[1], fromRun: clubMatch[2] };
  const runMatch = h.match(/^runs\/([A-Za-z0-9-]+)(?:\?from=clubs\/([A-Za-z0-9-]+))?$/);
  if (runMatch) return { name: "run", id: runMatch[1], fromClub: runMatch[2] };
  return { name: "home" };
}

export default function DiscoveryApp({ route }: { route: DiscoveryRoute }) {
  return (
    <>
      <SiteHeader />
      {route.name === "club" && <ClubDetailPage id={route.id} fromRun={route.fromRun} />}
      {route.name === "run" && <RunDetailPage id={route.id} fromClub={route.fromClub} />}
      <SiteFooter />
    </>
  );
}

/** Club initials for the list badge (e.g. "Laufclub Rheinufer" → "LR"). */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

/** Presentational club list — exported for tests. */
export function ClubList({ clubs, loop = false }: { clubs: PublicClub[]; loop?: boolean }) {
  const { t, locale } = useI18n();
  if (clubs.length === 0) return <p>{t("discovery.noClubsYet")}</p>;
  const copies = loop ? [-1, 0, 1] : [0];
  return (
    <ul aria-label={t("discovery.clubsLabel")} className="club-list">
      {copies.flatMap((copy) => clubs.map((club) => {
        const description = clubDescription(club, locale);
        return (
        <li key={`${copy}-${club.id}`} data-club-copy={copy} aria-hidden={copy !== 0 || undefined}>
          <a className="club-row" href={`#/clubs/${encodeURIComponent(club.id)}`} tabIndex={copy !== 0 ? -1 : undefined}>
            <span className="badge" aria-hidden="true">
              {club.logoUrl ? <img src={club.logoUrl} alt="" /> : initials(club.name)}
            </span>
            <div>
              <h3>
                <strong>{club.name}</strong>
              </h3>
              {description.text ? <p lang={description.lang}>{description.text}</p> : null}
            </div>
            <Chevron />
          </a>
        </li>
        );
      }))}
    </ul>
  );
}

function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <p>
      <a className="back" href={href}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M19 12H5m7-7-7 7 7 7" />
        </svg>
        {children}
      </a>
    </p>
  );
}

function ClubDetailPage({ id, fromRun }: { id: string; fromRun?: string }) {
  const { t } = useI18n();
  const [detail, setDetail] = useState<ClubDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // GET /api/clubs/:id is public; the stamp field is only set when a runner
    // session exists, which the logged-out discovery app never has.
    passportApi
      .club(id)
      .then(setDetail)
      .catch(() => setError(t("discovery.notFound")));
  }, [id, t]);

  return (
    <main className="detail-main" id="main-content" tabIndex={-1}>
      <BackLink href={fromRun ? `#/runs/${encodeURIComponent(fromRun)}` : "#meet-clubs"}>
        {fromRun ? t("clubDetail.backToRun") : t("discovery.allClubs")}
      </BackLink>
      {error && <p role="alert">{error}</p>}
      {!detail && !error && <p>{t("common.loading")}</p>}
      {detail && (
        <ClubDetailView
          detail={detail}
          showMemento={false}
          runHref={(run) =>
            `#/runs/${encodeURIComponent(run.id)}?from=clubs/${encodeURIComponent(id)}`
          }
        />
      )}
    </main>
  );
}

function RunDetailPage({ id, fromClub }: { id: string; fromClub?: string }) {
  const { t } = useI18n();
  const [run, setRun] = useState<PublicRun | null>(null);
  const [clubLogoUrl, setClubLogoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setRun(null);
    setClubLogoUrl(null);
    setError(null);
    publicApi
      .run(id)
      .then((r) => {
        if (!active) return;
        setRun(r);
        // The club endpoint is public; fetch it for the hero logo.
        return passportApi
          .club(r.clubId)
          .then((clubDetail) => {
            if (active) setClubLogoUrl(clubDetail.club.logoUrl);
          })
          .catch(() => undefined);
      })
      .catch(() => {
        if (active) setError(t("discovery.runNotFound"));
      });
    return () => { active = false; };
  }, [id, t]);

  return (
    <main className="detail-main" id="main-content" tabIndex={-1}>
      <BackLink href={fromClub ? `#/clubs/${encodeURIComponent(fromClub)}` : "#meet-clubs"}>
        {fromClub ? (run?.clubName ?? t("clubDetail.backToClub")) : t("discovery.allClubs")}
      </BackLink>
      {error && <p role="alert">{error}</p>}
      {!run && !error && <p>{t("common.loading")}</p>}
      {run && (
        <RunDetailView
          run={run}
          logoUrl={clubLogoUrl}
          clubHref={`#/clubs/${encodeURIComponent(run.clubId)}?from=runs/${encodeURIComponent(run.id)}`}
        />
      )}
    </main>
  );
}
