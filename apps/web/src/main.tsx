import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ClubWorkspace from "./club/ClubWorkspace";
import { I18nProvider, detectLocale } from "./i18n";
import "./style.css";

const isClubWorkspace = /^\/club-workspace\/?$/.test(window.location.pathname);

// Set the document language and title based on the detected locale.
const locale = detectLocale();
document.documentElement.lang = locale;
if (isClubWorkspace) {
  document.title = locale === "de" ? "Run-Club-Workspace · rundex" : "Run Club workspace · rundex";
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      {isClubWorkspace ? <ClubWorkspace /> : <App />}
    </I18nProvider>
  </StrictMode>
);
