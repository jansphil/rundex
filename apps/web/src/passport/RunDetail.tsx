import { useEffect, useState } from "react";
import type { StampImpression } from "@rundex/domain";
import { passportApi, publicApi, type ClubDetail, type PassportClub, type PublicRun } from "../lib/api";
import { useI18n } from "../i18n";
import { RunDetailView } from "../RunDetailView";
import type { StampMementoData } from "./StampMemento";

export default function RunDetail({
  runId,
  fromClub,
  demoImpressionForClub,
  demoStampForClub,
  passportClubs,
}: {
  runId: string;
  fromClub?: string;
  demoImpressionForClub?: (clubId: string) => StampImpression | undefined;
  demoStampForClub?: (clubId: string) => Pick<StampMementoData, "collectedAt" | "runTitle"> | null;
  passportClubs?: PassportClub[];
}) {
  const { t } = useI18n();
  const [run, setRun] = useState<PublicRun | null>(null);
  const [detail, setDetail] = useState<ClubDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setRun(null);
    setDetail(null);
    setError(null);
    publicApi
      .run(runId)
      .then((r) => {
        if (!active) return;
        setRun(r);
        // The club endpoint is public and includes the runner's stamp when logged in.
        return passportApi
          .club(r.clubId)
          .then((clubDetail) => {
            if (active) setDetail(clubDetail);
          })
          .catch(() => undefined);
      })
      .catch(() => {
        if (active) setError(t("runDetail.notFound"));
      });
    return () => { active = false; };
  }, [runId, t]);

  const club = detail?.club;
  const stamp = detail?.stamp;
  const demo = club ? demoStampForClub?.(club.id) : null;
  const impression = stamp?.impression ?? (club ? demoImpressionForClub?.(club.id) : undefined);
  const memento: StampMementoData | undefined = club && {
    clubId: club.id,
    name: club.name,
    logoUrl: club.logoUrl,
    stampUrl: club.stampUrl,
    stamped: !!stamp || !!demo || !!impression,
    impression,
    collectedAt: stamp?.scannedAt ?? demo?.collectedAt,
    runTitle: stamp?.runTitle ?? demo?.runTitle ?? null,
  };
  const passportIndex = run && passportClubs?.findIndex((entry) => entry.id === run.clubId);

  return (
    <main className="detail-main" id="main-content" tabIndex={-1}>
      <p>
        <a className="back" href={fromClub ? `#/clubs/${encodeURIComponent(fromClub)}` : "#/"}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M19 12H5m7-7-7 7 7 7" />
          </svg>
          {fromClub ? (run?.clubName ?? t("clubDetail.backToClub")) : t("clubDetail.backToPassport")}
        </a>
      </p>
      {error && <p role="alert">{error}</p>}
      {!run && !error && <p>{t("common.loading")}</p>}
      {run && (
        <RunDetailView
          run={run}
          logoUrl={club?.logoUrl}
          memento={memento}
          passportIndex={passportIndex ?? undefined}
        />
      )}
    </main>
  );
}
