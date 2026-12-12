// Footer from the rundex prototype design: wordmark plus the two taglines.
// When a runner session exists, a footer-styled Log out action is included.

export default function SiteFooter({ onLogout }: { onLogout?: () => void }) {
  return (
    <footer className="site-footer">
      <span className="wordmark">
        rundex<span>.</span>
      </span>
      <span>RUN TOGETHER. COLLECT THE STORIES.</span>
      <span>MADE FOR THE MILES AHEAD.</span>
      {onLogout && (
        <button type="button" className="footer-action" onClick={onLogout}>
          LOG OUT
        </button>
      )}
    </footer>
  );
}

