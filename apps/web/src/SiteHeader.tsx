// Brand header from the rundex prototype design: the "rundex." wordmark with
// the salmon dot on the left, the PAOBU brand mark on the right. White bar,
// burgundy ink.

export default function SiteHeader() {
  return (
    <header className="site-header">
      <a className="rundex-brand" href="/#/" aria-label="Rundex home">
        rundex<span>.</span>
      </a>
      <a className="paobu-brand" href="https://www.paoburun.com/" aria-label="PAOBU Run">
        <img src="/paobu-logo.avif" alt="PAOBU" />
      </a>
    </header>
  );
}
