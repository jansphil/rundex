// Brand header from the rundex prototype design: the "rundex." wordmark with
// the salmon dot on the left and the PAOBU brand mark on the right.
// White bar, burgundy ink.

import { useI18n } from "./i18n";

export default function SiteHeader() {
  const { t } = useI18n();

  return (
    <header className="site-header">
      <a className="skip-link" href="#main-content">
        {t("header.skipToContent")}
      </a>
      <a className="rundex-brand" href="/#/" aria-label={t("header.homeLabel")}>
        rundex<span>.</span>
      </a>
      <a className="paobu-brand" href="https://www.paoburun.com/" aria-label={t("header.paobuLabel")}>
        <img src="/paobu-logo.avif" alt="PAOBU" />
      </a>
    </header>
  );
}
