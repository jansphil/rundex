import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ClubApp from "./club/ClubApp";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";
import "./style.css";

const isClubWorkspace = /^\/club-workspace\/?$/.test(window.location.pathname);
if (isClubWorkspace) document.title = "Run Club workspace · rundex";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isClubWorkspace ? (
      <>
        <SiteHeader />
        <main>
          <ClubApp />
        </main>
        <SiteFooter />
      </>
    ) : <App />}
  </StrictMode>
);
