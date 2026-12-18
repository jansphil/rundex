// Brand header from the rundex prototype design: the "rundex." wordmark with
// the salmon dot on the left, the PAOBU brand mark on the right, and a
// DE | EN language toggle. White bar, burgundy ink.

import { useI18n } from "./i18n";

export default function SiteHeader() {
  const { locale, setLocale, t } = useI18n();

  return (
    <header className="site-header">
      <a className="rundex-brand" href="/#/" aria-label={t("header.homeLabel")}>
        rundex<span>.</span>
      </a>
      <nav className="lang-toggle" aria-label={t("header.languageLabel")}>
        <button
          type="button"
          className={locale === "de" ? "lang-btn active" : "lang-btn"}
          aria-label={t("header.switchToGerman")}
          aria-pressed={locale === "de"}
          onClick={() => setLocale("de")}
        >
          DE
        </button>
        <span className="lang-sep" aria-hidden="true">|</span>
        <button
          type="button"
          className={locale === "en" ? "lang-btn active" : "lang-btn"}
          aria-label={t("header.switchToEnglish")}
          aria-pressed={locale === "en"}
          onClick={() => setLocale("en")}
        >
          EN
        </button>
      </nav>
      <a className="paobu-brand" href="https://www.paoburun.com/" aria-label={t("header.paobuLabel")}>
        <img src="/paobu-logo.avif" alt="PAOBU" />
      </a>
    </header>
  );
}
