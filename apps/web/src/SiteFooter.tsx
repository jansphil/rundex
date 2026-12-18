// Footer from the rundex prototype design: the tagline on the left; when a
// runner session exists, a footer-styled Log out action sits on the right.

import { useI18n } from "./i18n";

export default function SiteFooter({ onLogout }: { onLogout?: () => void }) {
  const { t } = useI18n();
  return (
    <footer className="site-footer">
      <span className="tagline">{t("footer.tagline")}</span>
      {onLogout && (
        <button type="button" className="footer-action" onClick={onLogout}>
          {t("footer.logout")}
        </button>
      )}
    </footer>
  );
}
