import { useEffect, useState } from "react";
import type { StampImpression } from "@rundex/domain";
import { passportApi, type ClubDetail } from "../lib/api";
import { SocialLinks } from "../SocialLinks";
import { useI18n } from "../i18n";
import { RunRow } from "./RunsList";
import { StampMemento } from "./StampMemento";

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
}: {
  detail: ClubDetail;
  passportIndex?: number;
  demoStamp?: DemoStamp | null;
  demoImpression?: StampImpression;
}) {
  const { t } = useI18n();
  const { club, runs, stamp } = detail;
  const impression = stamp?.impression ?? demoImpression;
  const collected = !!stamp || !!demoStamp || !!demoImpression;
  const collectedAt = stamp?.scannedAt ?? demoStamp?.collectedAt;
  const runTitle = stamp?.runTitle ?? demoStamp?.runTitle ?? null;

  const header = (
    <div className="club-hero">
      {club.logoUrl ? <img src={club.logoUrl} alt="" className="club-logo vivid" /> : null}
      <h1>{club.name}</h1>
    </div>
  );
  const about = (
    <section aria-label={t("clubDetail.detailsLabel")} className="club-about">
      <h2>{t("clubDetail.aboutTitle")}</h2>
      <p>{club.description || t("common.noDescription")}</p>
      <SocialLinks websiteUrl={club.websiteUrl} stravaUrl={club.stravaUrl} instagramUrl={club.instagramUrl} />
    </section>
  );
  const memento = (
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
  );
  const upcomingRuns = (
    <section aria-label={t("passport.upcomingRunsLabel")} className="club-runs">
      <h2>{t("passport.upcomingRuns")}</h2>
      {runs.length === 0 ? (
        <p>{t("clubDetail.noUpcomingRuns")}</p>
      ) : (
        <ul className="runs">
          {runs.map((run) => (
            <li key={run.id}>
              <RunRow run={run} href={`#/runs/${encodeURIComponent(run.id)}?from=clubs/${encodeURIComponent(club.id)}`} hideClub />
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

export default function ClubDetail({
  clubId,
  fromRun,
  passportIndex,
  demoStamp,
  demoImpression,
}: {
  clubId: string;
  fromRun?: string;
  passportIndex?: number;
  demoStamp?: DemoStamp | null;
  demoImpression?: StampImpression;
}) {
  const { t } = useI18n();
  const [detail, setDetail] = useState<ClubDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDetail(null);
    setError(null);
    passportApi
      .club(clubId)
      .then(setDetail)
      .catch(() => setError(t("clubDetail.loadError")));
  }, [clubId, t]);

  return (
    <main className="detail-main">
      <p>
        <a className="back" href={fromRun ? `#/runs/${encodeURIComponent(fromRun)}` : "#/"}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M19 12H5m7-7-7 7 7 7" />
          </svg>
          {fromRun ? t("clubDetail.backToRun") : t("clubDetail.backToPassport")}
        </a>
      </p>
      {error && <p role="alert">{error}</p>}
      {!detail && !error && <p>{t("common.loading")}</p>}
      {detail && (
        <ClubDetailView
          detail={detail}
          passportIndex={passportIndex}
          demoStamp={demoStamp}
          demoImpression={demoImpression}
        />
      )}
    </main>
  );
}
