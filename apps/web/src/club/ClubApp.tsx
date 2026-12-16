import { useCallback, useEffect, useState } from "react";
import {
  MAX_RUN_DESCRIPTION_LENGTH,
  MAX_RUN_DISTANCE_LENGTH,
  MAX_RUN_MEETING_POINT_LENGTH,
  MAX_RUN_PACE_LENGTH,
  MAX_RUN_TITLE_LENGTH,
  validateRunPayload,
} from "@rundex/domain";
import { clubApi, publicApi, type Club, type Edition, type Run, type RunPayload } from "../lib/api";

// Run Club area: shared username + password login, then create/edit/delete
// the club's own runs. All times are local Europe/Berlin.

const emptyForm: RunPayload = { title: "", date: "", startTime: "", endTime: "", description: "", meetingPointLabel: "", meetingPointAddress: "", distance: "", pace: "" };

export default function ClubApp() {
  const [club, setClub] = useState<Club | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    clubApi
      .me()
      .then((body) => setClub(body.club))
      .catch(() => setClub(null))
      .finally(() => setLoading(false));
  }, []);

  const onLogout = async () => {
    await clubApi.logout();
    setClub(null);
  };

  if (loading) return <section aria-label="Run Club area" className="club-app">Loading…</section>;
  return (
    <section aria-label="Run Club area" className="club-app">
      {club && <p className="top-label">RUN CLUB WORKSPACE</p>}
      {error && <p role="alert">{error}</p>}
      {club ? <ClubRuns club={club} onLogout={onLogout} setError={setError} /> : <ClubLogin onLogin={setClub} setError={setError} />}
    </section>
  );
}

function ClubLogin({ onLogin, setError }: { onLogin: (club: Club) => void; setError: (msg: string | null) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = await clubApi.login(username, password);
      onLogin(body.club);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="club-login">
      <div className="club-login-intro">
        <p className="club-edition">
          RUNDEX <span>✳</span> RUN CLUB RALLY
        </p>
        <h1>
          Run club <span>workspace.</span>
        </h1>
        <p>Create and manage your club's runs for the rally. Each run gets its own collect link.</p>
      </div>
      <div className="club-login-form-wrap">
        <form onSubmit={submit} aria-label="Run Club login" className="login-form card">
          <h2>Log in</h2>
          <p>Log in with your club's shared username and password.</p>
      <label>
        Username
        <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
      </label>
      <label>
        Password
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
      </label>
          <button type="submit" disabled={busy}>
            {busy ? "Logging in…" : "Log in"}
          </button>
        </form>
      </div>
    </div>
  );
}

function ClubRuns({
  club,
  onLogout,
  setError,
}: {
  club: Club;
  onLogout: () => void;
  setError: (msg: string | null) => void;
}) {
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<RunPayload>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [edition, setEdition] = useState<Edition | null>(null);

  const refresh = useCallback(async () => {
    try {
      const body = await clubApi.listRuns();
      setRuns(body.runs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load runs");
    }
  }, [setError]);

  useEffect(() => {
    void refresh();
    // The edition window is needed for client-side run validation (public, no login).
    publicApi
      .clubs()
      .then((body) => setEdition(body.edition))
      .catch(() => setEdition(null));
  }, [refresh]);

  const startCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const startEdit = (run: Run) => {
    setEditingId(run.id);
    // The API stores ISO datetimes with offset; the form edits HH:MM local time.
    const toTime = (iso: string) => iso.slice(11, 16);
    setForm({
      title: run.title,
      date: run.date,
      startTime: toTime(run.startTime),
      endTime: toTime(run.endTime),
      description: run.description ?? "",
      meetingPointLabel: run.meetingPointLabel ?? "",
      meetingPointAddress: run.meetingPointAddress ?? "",
      distance: run.distance ?? "",
      pace: run.pace ?? "",
    });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    // Same shared rules as the API (the server re-checks authoritatively).
    const validation = validateRunPayload(form, edition ?? undefined);
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    setBusy(true);
    try {
      if (editingId) {
        await clubApi.updateRun(editingId, form);
      } else {
        await clubApi.createRun(form);
      }
      setEditingId(null);
      setForm(emptyForm);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the run");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (run: Run) => {
    setError(null);
    try {
      await clubApi.deleteRun(run.id);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the run");
    }
  };

  return (
    <div>
      <div className="club-head">
        <p>
          Logged in as <strong>{club.name}</strong> (@{club.username})
        </p>
        <button type="button" onClick={onLogout}>
          Log out
        </button>
      </div>

      <h3>Your runs</h3>
      {runs === null ? (
        <p>Loading runs…</p>
      ) : runs.length === 0 ? (
        <p>No runs yet — create your first run below.</p>
      ) : (
        <ul aria-label="Runs of this club">
          {runs.map((run) => (
            <li key={run.id}>
              <strong>{run.title}</strong> · {run.date}, {run.startTime.slice(11, 16)}–{run.endTime.slice(11, 16)}{" "}
              {run.distance ? `· ${run.distance}` : ""}
              {run.pace ? `· ${run.pace}` : ""}
              {run.meetingPointLabel ? `· Meeting point: ${run.meetingPointLabel}` : ""}{" "}
              <button type="button" onClick={() => startEdit(run)}>
                Edit
              </button>{" "}
              <button type="button" onClick={() => void remove(run)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}

      <h3>{editingId ? "Edit run" : "Create a run"}</h3>
      <form onSubmit={submit} aria-label={editingId ? "Edit run" : "Create run"}>
        <label>
          Title
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            maxLength={MAX_RUN_TITLE_LENGTH}
            required
          />
        </label>
        <label>
          Date
          <input
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
            required
          />
        </label>
        <label>
          Start time (Europe/Berlin)
          <input
            type="time"
            value={form.startTime}
            onChange={(e) => setForm({ ...form, startTime: e.target.value })}
            required
          />
        </label>
        <label>
          End time (Europe/Berlin)
          <input
            type="time"
            value={form.endTime}
            onChange={(e) => setForm({ ...form, endTime: e.target.value })}
            required
          />
        </label>
        <label>
          Description (optional, max {MAX_RUN_DESCRIPTION_LENGTH} chars){" "}
          <span aria-label="Description character count">
            {(form.description ?? "").length}/{MAX_RUN_DESCRIPTION_LENGTH}
          </span>
          <input
            value={form.description ?? ""}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="e.g. Easy 5k along the Rhine, all paces welcome"
            maxLength={MAX_RUN_DESCRIPTION_LENGTH}
          />
        </label>
        <label>
          Meeting point label (optional)
          <input
            value={form.meetingPointLabel ?? ""}
            onChange={(e) => setForm({ ...form, meetingPointLabel: e.target.value })}
            placeholder="e.g. Rheinufer, Burgplatz"
            maxLength={MAX_RUN_MEETING_POINT_LENGTH}
          />
        </label>
        <label>
          Meeting point address (optional, used for map links)
          <input
            value={form.meetingPointAddress ?? ""}
            onChange={(e) => setForm({ ...form, meetingPointAddress: e.target.value })}
            placeholder="e.g. Burgplatz, 40213 Düsseldorf"
            maxLength={MAX_RUN_MEETING_POINT_LENGTH}
          />
        </label>
        <label>
          Distance (optional)
          <input
            value={form.distance ?? ""}
            onChange={(e) => setForm({ ...form, distance: e.target.value })}
            placeholder="e.g. 5 km"
            maxLength={MAX_RUN_DISTANCE_LENGTH}
          />
        </label>
        <label>
          Pace (optional)
          <input
            value={form.pace ?? ""}
            onChange={(e) => setForm({ ...form, pace: e.target.value })}
            placeholder="e.g. 6:00–7:00 min/km"
            maxLength={MAX_RUN_PACE_LENGTH}
          />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? "Saving…" : editingId ? "Save changes" : "Create run"}
        </button>{" "}
        {editingId && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(emptyForm);
            }}
          >
            Cancel
          </button>
        )}
        {!editingId && <p>Each run gets a unique QR scan token when it is created.</p>}
      </form>
    </div>
  );
}
