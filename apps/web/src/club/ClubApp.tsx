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
import { useI18n } from "../i18n";

// Run Club area: shared username + password login, then create/edit/delete
// the club's own runs. All times are local Europe/Berlin.

const emptyForm: RunPayload = { title: "", date: "", startTime: "", endTime: "", description: "", meetingPointLabel: "", meetingPointAddress: "", distance: "", pace: "" };

export default function ClubApp() {
  const { t } = useI18n();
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

  if (loading) return <section aria-label={t("clubWorkspace.areaLabel")} className="club-app">{t("common.loading")}</section>;
  return (
    <section aria-label={t("clubWorkspace.areaLabel")} className="club-app">
      {club && <p className="top-label">{t("clubWorkspace.topLabel")}</p>}
      {error && <p role="alert">{error}</p>}
      {club ? <ClubRuns club={club} onLogout={onLogout} setError={setError} /> : <ClubLogin onLogin={setClub} setError={setError} />}
    </section>
  );
}

function ClubLogin({ onLogin, setError }: { onLogin: (club: Club) => void; setError: (msg: string | null) => void }) {
  const { t } = useI18n();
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
      setError(err instanceof Error ? err.message : t("clubWorkspace.loginFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="club-login">
      <div className="club-login-intro">
        <p className="club-edition">
          {t("clubWorkspace.rallyLabel")}
        </p>
        <h1>
          {t("clubWorkspace.title")} <span>{t("clubWorkspace.titleEm")}</span>
        </h1>
        <p>{t("clubWorkspace.intro")}</p>
      </div>
      <div className="club-login-form-wrap">
        <form onSubmit={submit} aria-label={t("clubWorkspace.loginLabel")} className="login-form card">
          <h2>{t("clubWorkspace.loginTitle")}</h2>
          <p>{t("clubWorkspace.loginHint")}</p>
      <label>
        {t("common.username")}
        <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
      </label>
      <label>
        {t("common.password")}
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
      </label>
          <button type="submit" disabled={busy}>
            {busy ? t("clubWorkspace.loggingIn") : t("clubWorkspace.loginTitle")}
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
  const { t } = useI18n();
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
      setError(err instanceof Error ? err.message : t("clubWorkspace.loadRunsError"));
    }
  }, [setError, t]);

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
      setError(err instanceof Error ? err.message : t("clubWorkspace.saveRunError"));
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
      setError(err instanceof Error ? err.message : t("clubWorkspace.deleteRunError"));
    }
  };

  return (
    <div>
      <div className="club-head">
        <p>
          {t("clubWorkspace.loggedInAs", { name: club.name, username: club.username })}
        </p>
        <button type="button" onClick={onLogout}>
          {t("common.logOut")}
        </button>
      </div>

      <h3>{t("clubWorkspace.yourRuns")}</h3>
      {runs === null ? (
        <p>{t("clubWorkspace.loadingRuns")}</p>
      ) : runs.length === 0 ? (
        <p>{t("clubWorkspace.noRunsYet")}</p>
      ) : (
        <ul aria-label={t("clubDetail.runsOfClubLabel")}>
          {runs.map((run) => (
            <li key={run.id}>
              <strong>{run.title}</strong> · {run.date}, {run.startTime.slice(11, 16)}–{run.endTime.slice(11, 16)}{" "}
              {run.distance ? `· ${run.distance}` : ""}
              {run.pace ? `· ${run.pace}` : ""}
              {run.meetingPointLabel ? `· ${t("clubWorkspace.meetingPointPrefix")}: ${run.meetingPointLabel}` : ""}{" "}
              <button type="button" onClick={() => startEdit(run)}>
                {t("common.edit")}
              </button>{" "}
              <button type="button" onClick={() => void remove(run)}>
                {t("common.delete")}
              </button>
            </li>
          ))}
        </ul>
      )}

      <h3>{editingId ? t("clubWorkspace.editRun") : t("clubWorkspace.createRun")}</h3>
      <form onSubmit={submit} aria-label={editingId ? t("clubWorkspace.editRunLabel") : t("clubWorkspace.createRunLabel")}>
        <label>
          {t("clubWorkspace.titleLabel")}
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            maxLength={MAX_RUN_TITLE_LENGTH}
            required
          />
        </label>
        <label>
          {t("clubWorkspace.dateLabel")}
          <input
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
            required
          />
        </label>
        <label>
          {t("clubWorkspace.startTimeLabel")}
          <input
            type="time"
            value={form.startTime}
            onChange={(e) => setForm({ ...form, startTime: e.target.value })}
            required
          />
        </label>
        <label>
          {t("clubWorkspace.endTimeLabel")}
          <input
            type="time"
            value={form.endTime}
            onChange={(e) => setForm({ ...form, endTime: e.target.value })}
            required
          />
        </label>
        <label>
          {t("clubWorkspace.descriptionLabel", { max: MAX_RUN_DESCRIPTION_LENGTH })}{" "}
          <span aria-label={t("clubWorkspace.descriptionCountLabel")}>
            {(form.description ?? "").length}/{MAX_RUN_DESCRIPTION_LENGTH}
          </span>
          <input
            value={form.description ?? ""}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder={t("clubWorkspace.descriptionPlaceholder")}
            maxLength={MAX_RUN_DESCRIPTION_LENGTH}
          />
        </label>
        <label>
          {t("clubWorkspace.meetingLabelLabel")}
          <input
            value={form.meetingPointLabel ?? ""}
            onChange={(e) => setForm({ ...form, meetingPointLabel: e.target.value })}
            placeholder={t("clubWorkspace.meetingLabelPlaceholder")}
            maxLength={MAX_RUN_MEETING_POINT_LENGTH}
          />
        </label>
        <label>
          {t("clubWorkspace.meetingAddressLabel")}
          <input
            value={form.meetingPointAddress ?? ""}
            onChange={(e) => setForm({ ...form, meetingPointAddress: e.target.value })}
            placeholder={t("clubWorkspace.meetingAddressPlaceholder")}
            maxLength={MAX_RUN_MEETING_POINT_LENGTH}
          />
        </label>
        <label>
          {t("clubWorkspace.distanceLabel")}
          <input
            value={form.distance ?? ""}
            onChange={(e) => setForm({ ...form, distance: e.target.value })}
            placeholder={t("clubWorkspace.distancePlaceholder")}
            maxLength={MAX_RUN_DISTANCE_LENGTH}
          />
        </label>
        <label>
          {t("clubWorkspace.paceLabel")}
          <input
            value={form.pace ?? ""}
            onChange={(e) => setForm({ ...form, pace: e.target.value })}
            placeholder={t("clubWorkspace.pacePlaceholder")}
            maxLength={MAX_RUN_PACE_LENGTH}
          />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? t("clubWorkspace.saving") : editingId ? t("clubWorkspace.saveChanges") : t("clubWorkspace.createRunButton")}
        </button>{" "}
        {editingId && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(emptyForm);
            }}
          >
            {t("common.cancel")}
          </button>
        )}
        {!editingId && <p>{t("clubWorkspace.qrTokenNote")}</p>}
      </form>
    </div>
  );
}
