import { appleMapsUrl, googleMapsUrl, mapQuery, runLongDate, timeWindow } from "./lib/text";
import type { PublicRun } from "./lib/api";
import { useI18n } from "./i18n";
import { StampMemento, type StampMementoData } from "./passport/StampMemento";

// Shared run detail page, used by both the passport (logged-in) and discovery
// (logged-out) apps. The logged-in version is canonical: hero with club logo,
// date line, distance/pace facts, meeting point with map links, then the stamp
// memento. The logo, club-link href, and memento are configurable so the
// logged-out discovery context can reuse the same component.

export function RunDetailView({
  run,
  logoUrl,
  clubHref,
  memento,
  passportIndex,
}: {
  run: PublicRun;
  logoUrl?: string | null;
  clubHref?: string;
  memento?: StampMementoData;
  passportIndex?: number;
}) {
  const { t, locale } = useI18n();
  const defaultClubHref = `#/clubs/${encodeURIComponent(run.clubId)}?from=runs/${encodeURIComponent(run.id)}`;
  return (
    <article className="passport-run-detail" aria-label={t("runDetail.runLabel", { title: run.title })}>
      <div className="run-hero">
        {logoUrl ? <img src={logoUrl} alt="" className="club-logo vivid" /> : null}
        <div>
          <h1>{run.title}</h1>
          <p className="club-name">
            {t("runDetail.byPreposition")}{" "}
            <a className="host-link" href={clubHref ?? defaultClubHref}>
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
