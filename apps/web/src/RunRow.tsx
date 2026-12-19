import type { PublicRun } from "./lib/api";
import { runDateParts, runWeekday, timeWindow } from "./lib/text";
import { useI18n } from "./i18n";

// Shared upcoming-run rows, used by both the passport (logged-in) and
// discovery (logged-out) apps. Prototype format (logos.js renderRuns): a date
// block, the run title, the hosting club · meeting point, and a details line
// "weekday, time · distance · pace". Rows link to the run detail page via
// their hash href.

export function Chevron() {
  return (
    <svg className="row-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}

export function RunRow({ run, href, hideClub = false }: { run: PublicRun; href: string; hideClub?: boolean }) {
  const { t, locale } = useI18n();
  const { month, day } = runDateParts(run.date, locale);
  const details = [`${runWeekday(run.date, locale)}, ${timeWindow(run.startTime, run.endTime)}`];
  if (run.distance) details.push(run.distance);
  if (run.pace) details.push(run.pace);
  const host = hideClub ? run.meetingPointLabel : [run.clubName, run.meetingPointLabel].filter(Boolean).join(" · ");
  return (
    <a className="run-link" href={href}>
      <span className="run-date">
        <span>{month}</span>
        <strong>{day}</strong>
      </span>
      <div className="run-body">
        <h3>{run.title}</h3>
        {host ? <span className="run-host">{host}</span> : null}
        <p className="run-details">{details.join(" · ")}</p>
      </div>
      <Chevron />
    </a>
  );
}

export function RunsList({ runs }: { runs: PublicRun[] }) {
  const { t } = useI18n();
  if (runs.length === 0) {
    return <p role="status">{t("passport.noUpcomingRuns")}</p>;
  }
  return (
    <ul aria-label={t("passport.upcomingRunsLabel")} className="runs-list">
      {runs.map((run) => (
        <li key={run.id}>
          <RunRow run={run} href={`#/runs/${encodeURIComponent(run.id)}`} />
        </li>
      ))}
    </ul>
  );
}
