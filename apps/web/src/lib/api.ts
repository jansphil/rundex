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

export const runnerApi = {
  me: () => request<Me>("/api/me"),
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
