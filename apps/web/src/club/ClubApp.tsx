import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import {
  MAX_RUN_DESCRIPTION_LENGTH,
  MAX_RUN_DISTANCE_LENGTH,
  MAX_RUN_MEETING_POINT_LENGTH,
  MAX_RUN_PACE_LENGTH,
  MAX_RUN_TITLE_LENGTH,
  validateRunPayload,
} from "@rundex/domain";
import { clubApi, publicApi, type Club, type Edition, type Run, type RunPayload } from "../lib/api";
import { runDateParts, runWeekday, timeWindow } from "../lib/text";
import { Chevron } from "../passport/RunsList";
import { useI18n } from "../i18n";

// Run Club area: shared username + password login, then create/edit/delete
// the club's own runs. The club session is owned by <ClubWorkspace /> so the
// page footer can offer Log out; this component renders login or workspace.
// All times are local Europe/Berlin.

const emptyForm: RunPayload = { title: "", date: "", startTime: "", endTime: "", description: "", meetingPointLabel: "", meetingPointAddress: "", distance: "", pace: "" };

// The workspace is hash-routed so the list, create, and edit each get their
// own page: #runs (or any unknown hash) is the list, #new the create form,
// #edit/<id> the edit form. Browser back/forward works because the view
// follows the hash.
type ClubView = { name: "list" } | { name: "new" } | { name: "edit"; id: string };

function parseClubView(hash: string): ClubView {
  const clean = hash.replace(/^#\/?/, "");
  if (clean === "new") return { name: "new" };
  const editMatch = clean.match(/^edit\/(.+)$/);
  if (editMatch) {
    try {
      return { name: "edit", id: decodeURIComponent(editMatch[1]) };
    } catch {
      return { name: "list" };
    }
  }
  return { name: "list" };
}

// The API stores ISO datetimes with offset; the form edits HH:MM local time.
function formFromRun(run: Run): RunPayload {
  return {
    title: run.title,
    date: run.date,
    startTime: run.startTime.slice(11, 16),
    endTime: run.endTime.slice(11, 16),
    description: run.description ?? "",
    meetingPointLabel: run.meetingPointLabel ?? "",
    meetingPointAddress: run.meetingPointAddress ?? "",
    distance: run.distance ?? "",
    pace: run.pace ?? "",
  };
}

export default function ClubApp({
  club,
  loading,
  error,
  setError,
  onLogin,
}: {
  club: Club | null;
  loading: boolean;
  error: string | null;
  setError: (msg: string | null) => void;
  onLogin: (club: Club) => void;
}) {
  const { t } = useI18n();
  if (loading) return <section aria-label={t("clubWorkspace.areaLabel")} className="club-app">{t("common.loading")}</section>;
  return (
    <section aria-label={t("clubWorkspace.areaLabel")} className="club-app">
      {error && <p role="alert">{error}</p>}
      {club ? <ClubRuns club={club} setError={setError} /> : <ClubLogin onLogin={onLogin} setError={setError} />}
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
  setError,
}: {
  club: Club;
  setError: (msg: string | null) => void;
}) {
  const { t, locale } = useI18n();
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [view, setView] = useState<ClubView>(() => parseClubView(window.location.hash));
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

  // The view follows the hash so browser back/forward moves between pages.
  useEffect(() => {
    const onHashChange = () => setView(parseClubView(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Each page starts at the top, like a real navigation.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  // Row click / deep link / back-forward into #edit/<id>: populate the form
  // from the loaded runs before paint (no empty-form flash); unknown ids
  // bounce back to the list with an error.
  useLayoutEffect(() => {
    if (view.name !== "edit" || runs === null) return;
    const run = runs.find((r) => r.id === view.id);
    if (!run) {
      setError(t("clubWorkspace.runNotFound"));
      window.location.hash = "runs";
      return;
    }
    if (editingId !== run.id) {
      setEditingId(run.id);
      setForm(formFromRun(run));
    }
  }, [view, runs, editingId, setError, t]);

  const goToList = () => {
    window.location.hash = "runs";
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError(null);
    window.location.hash = "new";
  };

  const cancelForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    goToList();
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
      goToList();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("clubWorkspace.saveRunError"));
    } finally {
      setBusy(false);
    }
  };

  // Delete lives on the edit page: remove the run being edited, then return
  // to the list.
  const removeEditing = async () => {
    if (!editingId) return;
    setError(null);
    try {
      await clubApi.deleteRun(editingId);
      setEditingId(null);
      setForm(emptyForm);
      await refresh();
      goToList();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("clubWorkspace.deleteRunError"));
    }
  };

  return (
    <div>
      <header className="club-workspace-head">
        <div>
          <h1>{club.name}</h1>
          <p className="club-signed-in">{t("clubWorkspace.signedInAs", { username: club.username })}</p>
        </div>
      </header>

      {view.name === "list" ? (
        <section aria-labelledby="club-runs-heading">
          <div className="club-section-head">
            <h2 className="club-section-title" id="club-runs-heading">
              {t("clubWorkspace.yourRuns")}
            </h2>
            <button type="button" className="club-new-run" onClick={openCreate}>
              {t("clubWorkspace.newRun")}
            </button>
          </div>
          {runs === null ? (
            <p>{t("clubWorkspace.loadingRuns")}</p>
          ) : runs.length === 0 ? (
            <div className="club-empty">
              <p>{t("clubWorkspace.noRunsYet")}</p>
            </div>
          ) : (
            <ul className="runs-list club-runs-list" aria-label={t("clubDetail.runsOfClubLabel")}>
              {runs.map((run) => {
                // Runner-style link rows: the whole row opens the edit page.
                // Date block, title, meeting point, "weekday, time · distance · pace".
                const { month, day } = runDateParts(run.date, locale);
                const details = [`${runWeekday(run.date, locale)}, ${timeWindow(run.startTime, run.endTime)}`];
                if (run.distance) details.push(run.distance);
                if (run.pace) details.push(run.pace);
                return (
                  <li key={run.id}>
                    <a className="run-link" href={`#edit/${encodeURIComponent(run.id)}`}>
                      <span className="run-date">
                        <span>{month}</span>
                        <strong>{day}</strong>
                      </span>
                      <div className="run-body">
                        <h3>{run.title}</h3>
                        {run.meetingPointLabel ? <span className="run-host">{run.meetingPointLabel}</span> : null}
                        <p className="run-details">{details.join(" · ")}</p>
                      </div>
                      <Chevron />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : (
        <section aria-labelledby="club-form-heading">
          <button type="button" className="club-back" onClick={cancelForm}>
            {t("clubWorkspace.backToRuns")}
          </button>
          <h2 className="club-section-title" id="club-form-heading">
            {view.name === "edit" ? t("clubWorkspace.editRun") : t("clubWorkspace.createRun")}
          </h2>
          {view.name === "edit" && (runs === null || !runs.some((r) => r.id === view.id)) ? (
            <p>{t("clubWorkspace.loadingRuns")}</p>
          ) : (
            <form
              onSubmit={submit}
              aria-label={view.name === "edit" ? t("clubWorkspace.editRunLabel") : t("clubWorkspace.createRunLabel")}
              className="club-run-form"
            >
              <fieldset>
                <legend>{t("clubWorkspace.groupRun")}</legend>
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
                  {t("clubWorkspace.descriptionLabel", { max: MAX_RUN_DESCRIPTION_LENGTH })}{" "}
                  <span className="char-count" aria-label={t("clubWorkspace.descriptionCountLabel")}>
                    {(form.description ?? "").length}/{MAX_RUN_DESCRIPTION_LENGTH}
                  </span>
                  <input
                    value={form.description ?? ""}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder={t("clubWorkspace.descriptionPlaceholder")}
                    maxLength={MAX_RUN_DESCRIPTION_LENGTH}
                  />
                </label>
              </fieldset>
              <fieldset>
                <legend>{t("clubWorkspace.groupWhen")}</legend>
                <div className="club-field-row">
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
                </div>
              </fieldset>
              <fieldset>
                <legend>{t("clubWorkspace.groupMeeting")}</legend>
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
              </fieldset>
              <fieldset>
                <legend>{t("clubWorkspace.groupDetails")}</legend>
                <div className="club-field-row club-field-row-2">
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
                </div>
              </fieldset>
              <div className="club-form-actions">
                <button type="submit" disabled={busy}>
                  {busy ? t("clubWorkspace.saving") : view.name === "edit" ? t("clubWorkspace.saveChanges") : t("clubWorkspace.createRunButton")}
                </button>
                <button type="button" onClick={cancelForm}>
                  {t("common.cancel")}
                </button>
                {view.name === "edit" && (
                  <button type="button" className="club-delete club-delete-page" onClick={() => void removeEditing()}>
                    {t("common.delete")}
                  </button>
                )}
              </div>
              {view.name === "new" && <p className="club-form-note">{t("clubWorkspace.qrTokenNote")}</p>}
            </form>
          )}
        </section>
      )}
    </div>
  );
}
