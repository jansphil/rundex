import { useEffect, useState } from "react";
import type { StampImpression } from "@rundex/domain";
import { passportApi, publicApi, type ClubDetail, type PassportClub, type PublicRun } from "../lib/api";
import { appleMapsUrl, googleMapsUrl, mapQuery, runLongDate, timeWindow } from "../lib/text";
import { useI18n } from "../i18n";
import { StampMemento, type StampMementoData } from "./StampMemento";

export function RunDetailView({ run, memento, passportIndex }: {
  run: PublicRun;
  memento?: StampMementoData;
  passportIndex?: number;
}) {
  const { t, locale } = useI18n();
  return (
    <article className="passport-run-detail" aria-label={t("runDetail.runLabel", { title: run.title })}>
      <div className="run-hero">
        {memento?.logoUrl ? <img src={memento.logoUrl} alt="" className="club-logo vivid" /> : null}
        <div>
          <h1>{run.title}</h1>
          <p className="club-name">
            {t("runDetail.byPreposition")}{" "}
            <a className="host-link" href={`#/clubs/${encodeURIComponent(run.clubId)}?from=runs/${encodeURIComponent(run.id)}`}>
              {run.clubName}
            </a>
          </p>
        </div>
      </div>
      <div className="run-layout">
        <section aria-label={t("runDetail.infoLabel")}>
          <p className="date-line">
            <time dateTime={run.date}>{runLongDate(run.date, locale)}</time>{" "}
            <span className="run-time">{timeWindow(run.startTime, run.endTime)}</span>
          </p>
          {run.description && <p className="run-description">{run.description}</p>}
          {(run.distance || run.pace) && (
            <dl className="facts">
              {run.distance && (
                <div className="fact">
                  <dt className="label">{t("common.distance")}</dt>
                  <dd className="value">{run.distance}</dd>
                </div>
              )}
              {run.pace && (
                <div className="fact">
                  <dt className="label">{t("common.pace")}</dt>
                  <dd className="value">{run.pace}</dd>
                </div>
              )}
            </dl>
          )}
        </section>
        {(run.meetingPointLabel || run.meetingPointAddress) && (
          <section className="run-meeting" aria-label={t("runDetail.meetingPointLabel")}>
            <h2>{t("common.meetingPoint")}</h2>
            {run.meetingPointLabel && (
              <p>
                <strong>{run.meetingPointLabel}</strong>
              </p>
            )}
            {run.meetingPointAddress && <p className="run-address">{run.meetingPointAddress}</p>}
            <div className="run-map-links">
              <a href={googleMapsUrl(mapQuery(run.meetingPointAddress, run.meetingPointLabel))} target="_blank" rel="noopener noreferrer">
                {t("runDetail.openGoogleMaps")}
              </a>
              <a href={appleMapsUrl(mapQuery(run.meetingPointAddress, run.meetingPointLabel))} target="_blank" rel="noopener noreferrer">
                {t("runDetail.openAppleMaps")}
              </a>
            </div>
          </section>
        )}
      </div>
      {memento && <StampMemento {...memento} passportIndex={passportIndex} />}
    </article>
  );
}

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
    <main className="detail-main">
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
      {run && <RunDetailView run={run} memento={memento} passportIndex={passportIndex ?? undefined} />}
    </main>
  );
}
