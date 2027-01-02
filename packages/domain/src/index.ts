// Pure domain logic for rundex. Vocabulary follows GLOSSARY.md.

import type { RunWindowStatus } from "./time";

export { stampImpression, type StampImpression } from "./stampImpression";
export { hashClubPassword, verifyClubPassword } from "./password";
export { berlinRunWindow, runWindowStatus, type RunWindow, type RunWindowStatus } from "./time";
export {
  validateRunPayload,
  MAX_RUN_TITLE_LENGTH,
  MAX_RUN_DESCRIPTION_LENGTH,
  MAX_RUN_MEETING_POINT_LENGTH,
  MAX_RUN_DISTANCE_LENGTH,
  MAX_RUN_PACE_LENGTH,
  type DateRange,
  type ParsedRunPayload,
  type RunPayloadResult,
} from "./run";

// --- Runner signup email (critique F10) ---
/** Shared email shape check so client and worker validation cannot drift apart. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// --- Scan-to-stamp (ticket #5) ---

/** The five distinct result screens of a QR scan (GET /scan/<token>). */
export type ScanResult = "success" | "unknown" | "not_started" | "ended" | "already_collected";

export interface Edition {
  id: string;
  city: string;
  /** ISO date (YYYY-MM-DD), interpreted in Europe/Berlin. */
  startDate: string;
  /** ISO date (YYYY-MM-DD), interpreted in Europe/Berlin. */
  endDate: string;
}

export type EditionStatus = "upcoming" | "active" | "ended";

const berlinDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Calendar date of `now` in Europe/Berlin as YYYY-MM-DD. */
export function berlinDate(now: Date): string {
  return berlinDateFormat.format(now);
}

/**
 * Calendar date of an offset-aware ISO datetime (e.g. a Run's start_time)
 * in Europe/Berlin as YYYY-MM-DD. Runs store only their start/end instants;
 * the display date is always derived from the start, never stored separately.
 */
export function berlinDateOfIso(iso: string): string {
  return berlinDateFormat.format(new Date(iso));
}

/**
 * Lifecycle of an Edition: "upcoming" before its start date, "active" from
 * start to end date (inclusive), "ended" after the end date — stamps lock.
 */
export function editionStatus(edition: Edition, now: Date): EditionStatus {
  const today = berlinDate(now);
  if (today < edition.startDate) return "upcoming";
  if (today > edition.endDate) return "ended";
  return "active";
}

// --- Runner auth: sessions and Firebase ID-token claims (spec issue #67, ticket #69) ---

/** A Runner session persists on the device for 30 days. */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The Firebase ID-token claims relevant to Runner identity, as verified by
 * the caller (signature, issuer, audience, expiry — ADR-0004). camelCase
 * field names; the worker maps the raw JWT claims (`sub`/`user_id`, `email`,
 * `email_verified`) onto this shape.
 */
export interface RunnerAuthClaims {
  /** Firebase user id (the `sub`/`user_id` claim). */
  uid: string;
  /** The token's email claim. */
  email: string;
  /** Whether Firebase has verified the email address (`email_verified`). */
  emailVerified: boolean;
}

/** Existing Runner lookup results the mapping rule decides from. */
export interface RunnerLookups<R> {
  /** The Runner whose firebase_uid matches the claims' uid, null when none. */
  byUid: R | null;
  /** The Runner whose email matches the claims' email, null when none. */
  byEmail: R | null;
}

/**
 * The outcome of the Runner mapping rule (GLOSSARY.md: one verified email =
 * one Runner): `existing` — the uid already belongs to a Runner; `link` — the
 * verified email belongs to a Runner (the caller backfills its firebase_uid);
 * `create` — no match, register a new Runner for the email.
 */
export type RunnerMapping<R> =
  | { kind: "existing"; runner: R }
  | { kind: "link"; runner: R }
  | { kind: "create"; email: string };

/**
 * The Runner mapping rule (spec issue #67, ADR-0004): resolve the Runner for
 * verified Firebase token claims. The firebase_uid match wins first; an email
 * match links only when the email is verified — an unverified email claim
 * never links to an existing Runner (account-takeover guard); anything else
 * creates a new Runner.
 */
export function resolveRunnerMapping<R>(
  claims: RunnerAuthClaims,
  lookups: RunnerLookups<R>,
): RunnerMapping<R> {
  if (lookups.byUid) return { kind: "existing", runner: lookups.byUid };
  if (claims.emailVerified && lookups.byEmail) return { kind: "link", runner: lookups.byEmail };
  return { kind: "create", email: claims.email };
}

// --- Personal Passport gamification (spec issue #18, ADR-0002) ---

/**
 * Fixed, hard-coded pool of motivational messages shown one per collected
 * Stamp, always in the same order for every runner (ADR-0002). The message
 * index is derived from the runner's stamp count, so the sequence is
 * deterministic and needs no storage.
 */
export const STAMP_MESSAGES: readonly string[] = [
  "First stamp — gotta run 'em all!",
  "Two down, the city is opening up.",
  "Nice — keep exploring new clubs!",
  "You're on a roll along the Rhine.",
  "Halfway vibes — every club counts.",
  "The passport is filling up nicely.",
  "Unstoppable — who's next?",
  "Almost a full book — legendary.",
];

/**
 * The motivational message for the `stampCount`-th collected Stamp of an
 * Edition (1-based), cycling through STAMP_MESSAGES in order. Counts below 1
 * are treated as the first stamp.
 */
export function stampMessageForCount(stampCount: number): string {
  const index = (Math.max(1, Math.floor(stampCount)) - 1) % STAMP_MESSAGES.length;
  return STAMP_MESSAGES[index];
}

/** The four possible outcomes of a runner scanning a QR code (POST /api/scan). */
export type ScanOutcome = "stamped" | "already-collected" | "not-live" | "invalid";

export interface ScanDecision {
  /** Whether the scanned code maps to a known Run. */
  codeKnown: boolean;
  /** Lifecycle status of the Run Club's Edition. */
  editionStatus: EditionStatus;
  /** Where now falls inside the Run's time window; null when no run was found. */
  windowStatus: RunWindowStatus | null;
  /** Whether the runner already holds this club's Stamp in this Edition. */
  alreadyStamped: boolean;
}

/**
 * The stamp-awarding rule: at most one Stamp per Runner per Run Club per
 * Edition. The duplicate check is scoped to the Edition (`alreadyStamped`),
 * so the same club can be stamped again in a later Edition. Scanning is only
 * live while the Edition is active and the Run's own time window is open;
 * after the Edition ends the Passport locks read-only and scans are not-live.
 */
export function scanOutcome(decision: ScanDecision): ScanOutcome {
  if (!decision.codeKnown) return "invalid";
  if (decision.editionStatus !== "active") return "not-live";
  if (decision.windowStatus !== "active") return "not-live";
  if (decision.alreadyStamped) return "already-collected";
  return "stamped";
}

/**
 * Edition-lock logic: when the Edition has ended, the Passport (and stamp
 * collection) is read-only — the final collection is preserved as a
 * completed book.
 */
export function passportReadOnly(status: EditionStatus): boolean {
  return status === "ended";
}

// --- Runner progress & completion (ticket #7) ---

/**
 * Whether a Runner's collected Stamps cover every Run Club of an Edition: the
 * Edition is complete for that Runner once the stamp count reaches the club
 * count (and there is at least one club to collect from). Completion is then
 * recorded per edition (see completed_editions in @rundex/db).
 */
export function isEditionComplete(stampCount: number, clubCount: number): boolean {
  return clubCount > 0 && stampCount >= clubCount;
}
