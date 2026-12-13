import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { passportApi, type ClubDetail } from "../lib/api";
import { stampCollectedDate } from "../lib/text";
import { RunRow } from "./RunsList";
import { StampShape } from "./StampShape";

// Prototype collect animation (club-press.js): when a stamp is simulated, the
// club page's memento panel slams the stamp in (press-impact), rings out
// and bursts particles, then finalizes into the collected state.
const PRESS_PARTICLES: Array<[number, number, number]> = [
  [0, -82, 20],
  [72, -58, 55],
  [96, 0, 95],
  [72, 65, 145],
  [0, 85, 190],
  [-72, 65, 235],
  [-96, 0, 280],
  [-72, -58, 325],
];

interface DemoStamp {
  collectedAt: string;
  runTitle: string | null;
  runDate: string | null;
}

function PressCollect({ detail, runTitle, onDone }: { detail: ClubDetail; runTitle: string | null; onDone: () => void }) {
  const [final, setFinal] = useState(false);
  const { club } = detail;
  const panelRef = useRef<HTMLElement>(null);
  const stampRef = useRef<HTMLSpanElement>(null);
  const finalMarkRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const startedRef = useRef(false);
  // Captured at finalize-time, consumed by the layout effect after the final
  // state commits (prototype club-press.js showFinal: FLIP ghost flight).
  const flightRef = useRef<{ start: DOMRect; startHeight: number; ghost: HTMLElement } | null>(null);

  // Prototype club-press.js showFinal: the press slam hands off to a ghost of
  // the stamp that flies (FLIP) into its final place in the memento panel,
  // while the panel height and copy ease in. Skipped under reduced motion.
  const finalize = useCallback(
    (skipMotion: boolean) => {
      if (startedRef.current) return;
      startedRef.current = true;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const start = stampRef.current?.getBoundingClientRect();
      const startHeight = panelRef.current?.getBoundingClientRect().height ?? 0;
      const ghost = stampRef.current?.cloneNode(true) as HTMLElement | undefined;
      if (!skipMotion && !reduce && start && ghost) {
        ghost.style.animation = "none";
        flightRef.current = { start, startHeight, ghost };
      }
      setFinal(true);
      onDone();
    },
    [onDone]
  );

  useEffect(() => {
    const t = window.setTimeout(() => finalize(false), 2400);
    return () => window.clearTimeout(t);
  }, [finalize]);

  useLayoutEffect(() => {
    if (!final) return;
    const flight = flightRef.current;
    flightRef.current = null;
    if (!flight) return;
    const panel = panelRef.current;
    const mark = finalMarkRef.current;
    const copy = copyRef.current;
    if (!panel || !mark || typeof panel.animate !== "function") return;
    const { start, startHeight, ghost } = flight;
    const end = mark.getBoundingClientRect();
    const endHeight = panel.getBoundingClientRect().height;
    ghost.setAttribute("aria-hidden", "true");
    Object.assign(ghost.style, {
      position: "fixed",
      left: `${start.left}px`,
      top: `${start.top}px`,
      width: `${start.width}px`,
      height: `${start.height}px`,
      zIndex: "30",
      pointerEvents: "none",
      margin: "0",
    });
    document.body.appendChild(ghost);
    mark.style.visibility = "hidden";
    panel.animate([{ height: `${startHeight}px` }, { height: `${endHeight}px` }], {
      duration: 650,
      easing: "cubic-bezier(.16,1,.3,1)",
    });
    copy?.animate(
      [
        { opacity: 0, transform: "translateY(8px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 450, delay: 150, easing: "ease-out", fill: "both" }
    );
    const scale = mark.offsetWidth / start.width;
    const dx = end.left + end.width / 2 - (start.left + start.width / 2);
    const dy = end.top + end.height / 2 - (start.top + start.height / 2);
    const flightAnim = ghost.animate(
      [
        { transform: "translate(0,0) scale(1) rotate(0deg)" },
        { transform: `translate(${dx}px,${dy}px) scale(${scale}) rotate(-7deg)` },
      ],
      { duration: 650, easing: "cubic-bezier(.16,1,.3,1)", fill: "forwards" }
    );
    const finish = () => {
      ghost.remove();
      mark.style.visibility = "";
    };
    flightAnim.finished.then(finish, finish);
  }, [final]);

  if (!final) {
    return (
      <aside className="rundex-memento pressing" ref={panelRef} aria-label={`${club.name} passport status`}>
        <div className="press-stage" aria-hidden="true">
          <span className="press-impression" />
          <span className="press-stamp" ref={stampRef}>
            <StampShape logoUrl={club.logoUrl} stamped={true} />
          </span>
          {PRESS_PARTICLES.map(([x, y, r], i) => (
            <span key={i} className="press-particle" style={{ ["--x" as never]: `${x}px`, ["--y" as never]: `${y}px`, ["--r" as never]: `${r}deg` }} />
          ))}
        </div>
        <div role="status" aria-live="polite">
          <div className="press-copy">Stamp collected!</div>
          <p className="press-sub">{club.name} is joining your passport.</p>
        </div>
        <button type="button" className="press-skip" onClick={() => finalize(true)}>
          Skip animation
        </button>
      </aside>
    );
  }
  return <Memento collected collectedAt={new Date().toISOString()} runTitle={runTitle} club={club} panelRef={panelRef} markRef={finalMarkRef} copyRef={copyRef} />;
}

// Prototype memento panel (delight.js): shown on club and run pages in both
// states — "In your passport" when collected, "A stamp to discover" when not.
function Memento({
  collected,
  collectedAt,
  runTitle,
  club,
  panelRef,
  markRef,
  copyRef,
}: {
  collected: boolean;
  collectedAt?: string;
  runTitle?: string | null;
  club: { id: string; name: string; logoUrl: string | null };
  panelRef?: React.Ref<HTMLElement>;
  markRef?: React.Ref<HTMLDivElement>;
  copyRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <aside
      className={`rundex-memento club-${club.id} ${collected ? "collected" : "uncollected"}`}
      ref={panelRef}
      aria-label={`${club.name} passport status`}
    >
      <div className="rundex-memento-mark" ref={markRef}>
        <StampShape logoUrl={club.logoUrl} stamped={collected} />
      </div>
      <div className="rundex-memento-copy" ref={copyRef}>
        <strong>{collected ? "In your passport" : "A stamp to discover"}</strong>
        {collected ? (
          <>
            <p className="collected-date">{collectedAt ? `Collected ${stampCollectedDate(collectedAt)}.` : "Collected."}</p>
            <p className="collected-run">{runTitle ? `Run: ${runTitle}` : "Run not recorded."}</p>
          </>
        ) : (
          <p>Run with {club.name} and collect their stamp.</p>
        )}
        <a href="#/">See your passport</a>
      </div>
    </aside>
  );
}

// Club detail page (spec issue #18, user stories 9–10, 15), in the prototype
// club.html order: hero with the tilted club logo, the about section, the
// memento panel (collected or not), then upcoming runs.

export function ClubDetailView({
  detail,
  demoStamp = null,
  collecting = false,
  onCollectDone,
  collectRunTitle = null,
}: {
  detail: ClubDetail;
  demoStamp?: DemoStamp | null;
  collecting?: boolean;
  onCollectDone?: () => void;
  collectRunTitle?: string | null;
}) {
  const { club, runs, stamp } = detail;
  const collected = !!stamp || !!demoStamp;
  const collectedAt = stamp?.scannedAt ?? demoStamp?.collectedAt;
  const runTitle = stamp?.runTitle ?? demoStamp?.runTitle ?? null;

  const header = (
    <div className="club-hero">
      {club.logoUrl ? <img src={club.logoUrl} alt="" className={collected ? "club-logo vivid" : "club-logo dull"} /> : null}
      <div>
        <h2>{club.name}</h2>
        <p className="sub">Run club</p>
      </div>
    </div>
  );
  const detailsCard = (
    <section aria-label="Club details" className="club-details">
      <h3>About the club</h3>
      <p>{club.description || "No description yet."}</p>
    </section>
  );
  const memento = collecting ? (
    onCollectDone ? (
      <PressCollect detail={detail} runTitle={collectRunTitle} onDone={onCollectDone} />
    ) : null
  ) : (
    <Memento collected={collected} collectedAt={collectedAt} runTitle={runTitle} club={club} />
  );
  const runsCard = (
    <section aria-label="Upcoming runs" className="club-runs">
      <h3>Upcoming runs</h3>
      <p className="intro">Find your next run with {club.name}.</p>
      {runs.length === 0 ? (
        <p>No upcoming runs right now.</p>
      ) : (
        <ul className="runs">
          {runs.map((run) => (
            <li key={run.id}>
              <RunRow run={run} href={`#/runs/${encodeURIComponent(run.id)}?from=clubs/${encodeURIComponent(club.id)}`} hideClub />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
  return (
    <section aria-label={`Run club ${club.name}`}>
      {header}
      {detailsCard}
      {memento}
      {runsCard}
    </section>
  );
}

export default function ClubDetail({
  clubId,
  fromRun,
  collecting,
  onCollectDone,
  collectRunTitle,
  demoStamp,
}: {
  clubId: string;
  fromRun?: string;
  collecting?: boolean;
  onCollectDone?: () => void;
  collectRunTitle?: string | null;
  demoStamp?: DemoStamp | null;
}) {
  const [detail, setDetail] = useState<ClubDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDetail(null);
    setError(null);
    passportApi
      .club(clubId)
      .then(setDetail)
      .catch(() => setError("Could not load this run club."));
  }, [clubId]);

  return (
    <main className="detail-main">
      <p>
        <a className="back" href={fromRun ? `#/runs/${encodeURIComponent(fromRun)}` : "#/"}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M19 12H5m7-7-7 7 7 7" />
          </svg>
          {fromRun ? "Back to run" : "Back to passport"}
        </a>
      </p>
      {error && <p role="alert">{error}</p>}
      {!detail && !error && <p>Loading…</p>}
      {detail && (
        <ClubDetailView
          detail={detail}
          demoStamp={demoStamp}
          collecting={collecting}
          onCollectDone={onCollectDone}
          collectRunTitle={collectRunTitle}
        />
      )}
    </main>
  );
}
