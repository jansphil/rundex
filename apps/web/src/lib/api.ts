// Client for the club-scoped API of the rundex worker (same origin, so the
// HttpOnly session cookie flows automatically).

export interface Club {
  id: string;
  name: string;
  username: string;
}

export interface Run {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  meetingPoint: string | null;
  qrToken: string;
}

export interface RunPayload {
  title: string;
  date: string;
  startTime: string; // HH:MM, Europe/Berlin
  endTime: string; // HH:MM, Europe/Berlin
  meetingPoint?: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    let message = `Request failed with ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // keep the status-based message
    }
    throw new Error(message);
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
  logoUrl: string | null;
}

export interface PublicRun {
  id: string;
  title: string;
  date: string;
  /** ISO datetime with Europe/Berlin offset. */
  startTime: string;
  /** ISO datetime with Europe/Berlin offset. */
  endTime: string;
  meetingPoint: string | null;
  clubId: string;
  clubName: string;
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

export const runnerApi = {
  me: () => request<Me>("/api/me"),
  progress: () => request<RunnerProgress>("/api/me/progress"),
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
