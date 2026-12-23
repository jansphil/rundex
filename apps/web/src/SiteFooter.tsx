// Footer from the rundex prototype design: the tagline on the left; a
// text-only DE | EN language toggle and, when a runner or club session
// exists, a footer-styled Log out action sit on the right.

import { useI18n } from "./i18n";

export default function SiteFooter({ onLogout }: { onLogout?: () => void }) {
  const { locale, setLocale, t } = useI18n();
  return (
    <footer className="site-footer">
      <span className="tagline">{t("footer.tagline")}</span>
      <div className="footer-right">
        <a className="footer-clubs-link" href="/club-workspace">
          {t("footer.forClubs")}
        </a>
        <nav className="footer-lang" aria-label={t("footer.languageLabel")}>
          <button
            type="button"
            className={locale === "de" ? "footer-lang-btn active" : "footer-lang-btn"}
            aria-label={t("footer.switchToGerman")}
            aria-pressed={locale === "de"}
            onClick={() => setLocale("de")}
          >
            DE
          </button>
          <span className="footer-lang-sep" aria-hidden="true">|</span>
          <button
            type="button"
            className={locale === "en" ? "footer-lang-btn active" : "footer-lang-btn"}
            aria-label={t("footer.switchToEnglish")}
            aria-pressed={locale === "en"}
            onClick={() => setLocale("en")}
          >
            EN
          </button>
        </nav>
        {onLogout && (
          <button type="button" className="footer-action" onClick={onLogout}>
            {t("footer.logout")}
          </button>
        )}
      </div>
    </footer>
  );
}
