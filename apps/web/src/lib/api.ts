// Client for the club-scoped API of the rundex worker (same origin, so the
// HttpOnly session cookie flows automatically).

import type { StampImpression } from "@rundex/domain";

export interface Club {
  id: string;
  name: string;
  username: string;
}

export interface Run {
  id: string;
  title: string;
  /** Calendar date in Europe/Berlin, derived from startTime by the API. */
  date: string;
  description: string | null;
  startTime: string;
  endTime: string;
  meetingPointLabel: string | null;
  meetingPointAddress: string | null;
  distance: string | null;
  pace: string | null;
  qrToken: string;
}

export interface RunPayload {
  title: string;
  date: string;
  startTime: string; // HH:MM, Europe/Berlin
  endTime: string; // HH:MM, Europe/Berlin
  description?: string;
  distance?: string;
  pace?: string;
  meetingPointLabel?: string;
  meetingPointAddress?: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    let message = `Request failed with ${res.status}`;
    let code: string | undefined;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) {
        message = body.error;
        // Carry the server's error code on the thrown error so callers can
        // map it to localized copy (firebaseErrorCode reads `code`) — e.g.
        // "email_not_verified" from a refused session exchange (spec #67).
        code = body.error;
      }
    } catch {
      // keep the status-based message
    }
    throw Object.assign(new Error(message), code ? { code } : {});
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// Public discovery API (ticket #6): no login required, read-only.

export interface Edition {
  id: string;
  city: string;
  startDate: string;
  endDate: string;
  /** Edition lifecycle status (ticket #9): "upcoming" | "active" | "ended". */
  status: EditionStatus;
}

export type EditionStatus = "upcoming" | "active" | "ended";

export interface ChecklistEntry {
  clubId: string;
  name: string;
  collected: boolean;
}

export interface Me {
  email: string;
  displayName: string | null;
  edition: Edition | null;
  checklist: ChecklistEntry[];
  completed: boolean;
}

export interface PublicClub {
  id: string;
  name: string;
  description: string;
  /** German translation of the description, when set (critique F16). */
  descriptionDe?: string;
  logoUrl: string | null;
  stampUrl?: string;
}

export interface PublicRun {
  id: string;
  title: string;
  /** Calendar date in Europe/Berlin, derived from startTime by the API. */
  date: string;
  description: string | null;
  /** ISO datetime with Europe/Berlin offset. */
  startTime: string;
  /** ISO datetime with Europe/Berlin offset. */
  endTime: string;
  meetingPointLabel: string | null;
  meetingPointAddress: string | null;
  distance: string | null;
  pace: string | null;
  clubId: string;
  clubName: string;
  /**
   * Testing aid: the QR scan token of the run's collect link. The API returns
   * it solely on non-production deployments (ENVIRONMENT != "production") to a
   * logged-in runner; it is absent everywhere else.
   */
  qrToken?: string;
}

export const publicApi = {
  clubs: () => request<{ edition: Edition | null; clubs: PublicClub[] }>("/api/clubs"),
  runs: () => request<{ edition: Edition | null; runs: PublicRun[] }>("/api/runs"),
  run: (id: string) => request<PublicRun>(`/api/runs/${encodeURIComponent(id)}`),
};

// Runner profile + private progress checklist (ticket #7): session cookie flows
// automatically. GET /api/me/progress returns only the caller's own stamps.
// GET /api/me returns the profile plus the edition lifecycle (ticket #9) and
// the checklist/completion fields (ticket #7).

export interface ProgressEdition {
  id: string;
  city: string;
  startDate: string;
  endDate: string;
  status: EditionStatus;
}

export interface ProgressClub {
  id: string;
  name: string;
  description: string;
  logoUrl: string | null;
  collected: boolean;
  scannedAt: string | null;
}

export interface RunnerProgress {
  edition: ProgressEdition | null;
  clubs: ProgressClub[];
  collected: number;
  total: number;
  completed: boolean;
  completedAt: string | null;
}

// Runner auth session exchange (ticket #73, spec #67, ADR-0004): the SPA signs
// in with Firebase, then posts the ID token once; the worker verifies it and
// sets the rundex_session HttpOnly cookie — the only session afterwards.
// Logout deletes the D1 session row and clears the cookie.
export const authApi = {
  session: (idToken: string) =>
    request<{ status: string }>("/api/auth/session", { method: "POST", body: JSON.stringify({ idToken }) }),
  logout: () => request<{ status: string }>("/api/auth/logout", { method: "POST" }),
};

export const runnerApi = {
  me: () => request<Me>("/api/me"),
  progress: () => request<RunnerProgress>("/api/me/progress"),
};

// Runner-facing Passport API (spec issue #18, ADR-0002): the home screen grid
// state, the in-app scan flow, and club detail with the caller's stamp record.

export interface PassportClub {
  id: string;
  logoUrl: string | null;
  stampUrl?: string;
  stamped: boolean;
  impression: StampImpression;
}

export interface PassportBody {
  edition: Edition | null;
  /** Logo-only grid: clubs in alphabetical order, identified by tapping. */
  clubs: PassportClub[];
  collected: number;
  total: number;
  /** Read-only once the Edition has ended. */
  locked: boolean;
}

export type ScanApiResult = "stamped" | "already-collected" | "not-live" | "invalid";

export interface ScanResultBody {
  result: ScanApiResult;
  stamp?: { id: string; clubId: string; runId: string; scannedAt: string };
  club?: { id: string; name: string; logoUrl: string | null };
  impression?: StampImpression;
  stampUrl?: string;
  run?: {
    id: string;
    title: string;
    date: string;
    description: string | null;
    startTime: string;
    endTime: string;
    meetingPointLabel: string | null;
    meetingPointAddress: string | null;
  };
  /** Motivational message from the fixed pool; present on "stamped". */
  message?: string;
  collected?: number;
  total?: number;
}

export interface StampRecord {
  clubId: string;
  scannedAt: string;
  runId: string;
  runTitle: string | null;
  runDate: string | null;
  meetingPointLabel: string | null;
  meetingPointAddress: string | null;
  impression: StampImpression;
}

export interface ClubDetail {
  club: {
    id: string;
    name: string;
    description: string;
    /** German translation of the description, when set (critique F16). */
    descriptionDe?: string;
    logoUrl: string | null;
    stampUrl?: string;
    /** Social Links (GLOSSARY.md): omitted by the API when not set. */
    websiteUrl?: string;
    stravaUrl?: string;
    instagramUrl?: string;
  };
  edition: Edition | null;
  runs: PublicRun[];
  stamp: StampRecord | null;
}

export const passportApi = {
  passport: () => request<PassportBody>("/api/passport"),
  scan: (code: string) => request<ScanResultBody>("/api/scan", { method: "POST", body: JSON.stringify({ code }) }),
  club: (id: string) => request<ClubDetail>(`/api/clubs/${encodeURIComponent(id)}`),
};

export const clubApi = {
  me: () => request<{ club: Club }>("/api/club/me"),
  login: (username: string, password: string) =>
    request<{ club: Club }>("/api/club/login", { method: "POST", body: JSON.stringify({ username, password }) }),
  logout: () => request<void>("/api/club/logout", { method: "POST" }),
  listRuns: () => request<{ runs: Run[] }>("/api/club/runs"),
  createRun: (run: RunPayload) => request<Run>("/api/club/runs", { method: "POST", body: JSON.stringify(run) }),
  updateRun: (id: string, run: RunPayload) =>
    request<Run>(`/api/club/runs/${id}`, { method: "PUT", body: JSON.stringify(run) }),
  deleteRun: (id: string) => request<void>(`/api/club/runs/${id}`, { method: "DELETE" }),
};
