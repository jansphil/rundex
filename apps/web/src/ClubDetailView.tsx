import type { StampImpression } from "@rundex/domain";
import type { ClubDetail, PublicRun } from "./lib/api";
import { SocialLinks } from "./SocialLinks";
import { useI18n } from "./i18n";
import { RunRow } from "./RunRow";
import { clubDescription } from "./lib/text";
import { StampMemento } from "./passport/StampMemento";

// Shared club detail page, used by both the passport (logged-in) and discovery
// (logged-out) apps. The logged-in version is canonical: hero, about, upcoming
// runs, then the stamp memento. The memento and run-link href are configurable
// so the logged-out discovery context can reuse the same component.

interface DemoStamp {
  collectedAt: string;
  runTitle: string | null;
  runDate: string | null;
}

export function ClubDetailView({
  detail,
  passportIndex,
  demoStamp = null,
  demoImpression,
  showMemento = true,
  runHref,
}: {
  detail: ClubDetail;
  passportIndex?: number;
  demoStamp?: DemoStamp | null;
  demoImpression?: StampImpression;
  showMemento?: boolean;
  runHref?: (run: PublicRun) => string;
}) {
  const { t, locale } = useI18n();
  const { club, runs, stamp } = detail;
  const description = clubDescription(club, locale);
  const impression = stamp?.impression ?? demoImpression;
  const collected = !!stamp || !!demoStamp || !!demoImpression;
  const collectedAt = stamp?.scannedAt ?? demoStamp?.collectedAt;
  const runTitle = stamp?.runTitle ?? demoStamp?.runTitle ?? null;
  const defaultRunHref = (run: PublicRun) =>
    `#/runs/${encodeURIComponent(run.id)}?from=clubs/${encodeURIComponent(club.id)}`;
  const hrefFor = runHref ?? defaultRunHref;

  const header = (
    <div className="club-hero">
      {club.logoUrl ? <img src={club.logoUrl} alt="" className="club-logo vivid" /> : null}
      <h1>{club.name}</h1>
    </div>
  );
  const about = (
    <section aria-label={t("clubDetail.detailsLabel")} className="club-about">
      <h2>{t("clubDetail.aboutTitle")}</h2>
      <p lang={description.lang}>{description.text || t("common.noDescription")}</p>
      <SocialLinks websiteUrl={club.websiteUrl} stravaUrl={club.stravaUrl} instagramUrl={club.instagramUrl} />
    </section>
  );
  const memento = showMemento ? (
    <StampMemento
      stamped={collected}
      collectedAt={collectedAt}
      runTitle={runTitle}
      clubId={club.id}
      name={club.name}
      logoUrl={club.logoUrl}
      stampUrl={club.stampUrl}
      impression={impression}
      passportIndex={passportIndex}
    />
  ) : null;
  const upcomingRuns = (
    <section aria-label={t("passport.upcomingRunsLabel")} className="club-runs">
      <h2>{t("passport.upcomingRuns")}</h2>
      {runs.length === 0 ? (
        <p>{t("clubDetail.noUpcomingRuns")}</p>
      ) : (
        <ul className="runs">
          {runs.map((run) => (
            <li key={run.id}>
              <RunRow run={run} href={hrefFor(run)} hideClub />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
  return (
    <section className="passport-club-detail" aria-label={t("clubDetail.runClubLabel", { name: club.name })}>
      {header}
      {about}
      {upcomingRuns}
      {memento}
    </section>
  );
}
