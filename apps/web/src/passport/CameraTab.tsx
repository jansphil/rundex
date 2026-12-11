import { useEffect, useRef, useState } from "react";
import { passportApi, type ScanResultBody } from "../lib/api";

// Camera tab (spec issue #18, user stories 11–13, 16–17): scan a run club's
// QR code during a run. Uses the browser's BarcodeDetector with the device
// camera when available, with a manual code entry fallback. A successful
// scan plays the stamp-in animation (logo dull → vivid) with the motivational
// message and ends on the stamp detail view; duplicates and not-live or
// invalid codes get friendly messages pointing at the Runs tab.

export function ScanResultView({ result, onShowStamp }: { result: ScanResultBody; onShowStamp: (clubId: string) => void }) {
  if (result.result === "stamped" && result.stamp && result.club) {
    return (
      <div role="status" className="scan-result scan-stamped" data-result="stamped">
        {result.club.logoUrl ? (
          <img src={result.club.logoUrl} alt="" className="club-logo vivid stamp-in" />
        ) : null}
        <p className="scan-message">{result.message ?? "Stamp collected!"}</p>
        <button type="button" onClick={() => onShowStamp(result.stamp!.clubId)}>
          View stamp
        </button>
      </div>
    );
  }
  if (result.result === "already-collected") {
    return (
      <div role="status" className="scan-result" data-result="already-collected">
        <p>
          Already collected — you already have the stamp of{" "}
          <strong>{result.club?.name ?? "this club"}</strong> in this edition.
        </p>
      </div>
    );
  }
  return (
    <div role="status" className="scan-result" data-result={result.result}>
      <p>
        {result.result === "not-live"
          ? "This code is not live right now — check the Runs tab for runs happening today."
          : "This code is not recognized — check the Runs tab and scan a club's current QR code at its run."}
      </p>
    </div>
  );
}

// Confetti burst positions for the celebration overlay (prototype collection.js).
const CONFETTI: Array<[number, number, number]> = [
  [0, -92, 20],
  [72, -66, 55],
  [100, -10, 95],
  [78, 70, 145],
  [0, 95, 190],
  [-76, 70, 235],
  [-100, -10, 280],
  [-73, -67, 325],
];

export function Celebration({ result, onDone }: { result: ScanResultBody; onDone: () => void }) {
  if (result.result !== "stamped" || !result.stamp) return null;
  return (
    <div className="celebration" role="dialog" aria-modal="true" aria-labelledby="celebration-title">
      <div className="celebration-card">
        <div className="celebration-art" aria-hidden="true">
          <div className="celebration-ring" />
          {result.club?.logoUrl ? <img src={result.club.logoUrl} alt="" className="celebration-mark" /> : null}
          {CONFETTI.map(([x, y, r], i) => (
            <span key={i} className="celebration-piece" style={{ ["--x" as never]: `${x}px`, ["--y" as never]: `${y}px`, ["--r" as never]: `${r}deg` }} />
          ))}
        </div>
        <h2 id="celebration-title">Stamp collected!</h2>
        <p>{result.message ?? "Keep the good runs going."}</p>
        {typeof result.collected === "number" && typeof result.total === "number" && (
          <p className="celebration-progress" aria-live="polite">
            {result.collected}/{result.total} stamps collected
          </p>
        )}
        <button type="button" className="celebration-done" onClick={onDone}>
          Back to my passport
        </button>
      </div>
    </div>
  );
}

export default function CameraTab({ locked, onShowStamp }: { locked: boolean; onShowStamp: (clubId: string) => void }) {
  const [code, setCode] = useState("");
  const [result, setResult] = useState<ScanResultBody | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Best-effort live camera scanning via BarcodeDetector (no extra dependency).
  useEffect(() => {
    interface BarcodeDetectorLike {
      detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
    }
    const Detector = (window as unknown as { BarcodeDetector?: new (o?: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
    const video = videoRef.current;
    if (!Detector || !video) return;
    const detector = new Detector({ formats: ["qr_code"] });
    let cancelled = false;
    let raf = 0;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        video.srcObject = stream;
        await video.play();
        const tick = async () => {
          if (cancelled) return;
          try {
            const codes = await detector.detect(video);
            if (codes.length > 0 && codes[0].rawValue) void submit(codes[0].rawValue);
          } catch {
            // frame not decodable — keep scanning
          }
          raf = requestAnimationFrame(() => void tick());
        };
        raf = requestAnimationFrame(() => void tick());
      } catch {
        // No camera / permission denied — manual entry stays available.
      }
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(scannedCode: string) {
    const trimmed = scannedCode.trim();
    if (!trimmed || busy || locked) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const scanResult = await passportApi.scan(trimmed);
      setResult(scanResult);
      // A successful scan shows the celebration overlay; its Done button ends
      // on the stamp detail view (story 12).
    } catch {
      setError("Scan failed — try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Scan a QR code">
      <h2>Scan</h2>
      {locked && (
        <p role="status" className="passport-locked">
          This edition has ended — scanning is locked.
        </p>
      )}
      <video ref={videoRef} muted playsInline className="camera-preview" aria-label="Camera preview" />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(code);
        }}
      >
        <label htmlFor="scan-code">QR code</label>
        <input
          id="scan-code"
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Scan or paste the run's code"
          autoComplete="off"
        />
        <button type="submit" disabled={busy || locked || !code.trim()}>
          {busy ? "Scanning…" : "Collect stamp"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && <ScanResultView result={result} onShowStamp={onShowStamp} />}
      {result?.result === "stamped" && result.stamp && (
        <Celebration result={result} onDone={() => onShowStamp(result.stamp!.clubId)} />
      )}
    </section>
  );
}
