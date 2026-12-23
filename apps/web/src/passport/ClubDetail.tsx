import { useEffect, useState } from "react";
import type { StampImpression } from "@rundex/domain";
import { passportApi, type ClubDetail } from "../lib/api";
import { useI18n } from "../i18n";
import { ClubDetailView } from "../ClubDetailView";

interface DemoStamp {
  collectedAt: string;
  runTitle: string | null;
  runDate: string | null;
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
    <main className="detail-main" id="main-content" tabIndex={-1}>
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
