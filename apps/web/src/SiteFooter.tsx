// Footer from the rundex prototype design: the tagline on the left; when a
// runner session exists, a footer-styled Log out action sits on the right.

export default function SiteFooter({ onLogout }: { onLogout?: () => void }) {
  return (
    <footer className="site-footer">
      <span className="tagline">Run together. Collect the memories.</span>
      {onLogout && (
        <button type="button" className="footer-action" onClick={onLogout}>
          LOG OUT
        </button>
      )}
    </footer>
  );
}

