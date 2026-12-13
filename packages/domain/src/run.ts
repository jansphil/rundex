// Shared validation for the club run payload (create + update). One function
// used authoritatively by the worker API and by the web form for inline
// feedback, so the rules and the error messages can never drift apart.
// Vocabulary follows GLOSSARY.md (Run, Description, Meeting Point).

import { berlinRunWindow, type RunWindow } from "./time";

/** Field length caps for a Run's free-text fields. */
export const MAX_RUN_TITLE_LENGTH = 80;
export const MAX_RUN_DESCRIPTION_LENGTH = 200;
export const MAX_RUN_MEETING_POINT_LENGTH = 200;
export const MAX_RUN_DISTANCE_LENGTH = 50;
export const MAX_RUN_PACE_LENGTH = 50;

/** A Run's calendar date range (YYYY-MM-DD) — e.g. its Edition's window. */
export interface DateRange {
  startDate: string;
  endDate: string;
}

/** Normalized run fields parsed from a create/update payload. */
export interface ParsedRunPayload {
  title: string;
  date: string;
  start: string;
  end: string;
  description: string | null;
  meetingPointLabel: string | null;
  meetingPointAddress: string | null;
  distance: string | null;
  pace: string | null;
}

export type RunPayloadResult =
  | { ok: true; run: ParsedRunPayload; window: RunWindow }
  | { ok: false; error: string };

const optionalText = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

/** The cap-violation message for a field, or null when within the cap. */
const capError = (value: string | null, max: number, field: string): string | null =>
  value !== null && value.length > max ? `${field} must be at most ${max} characters` : null;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Validates a club run payload. Times are HH:MM local Europe/Berlin on `date`.
 * When `edition` is given, the run's calendar date must fall within it,
 * judged by the start date (the date round-trips unchanged through
 * berlinRunWindow, so the input date is the derived date).
 */
export function validateRunPayload(body: unknown, edition?: DateRange): RunPayloadResult {
  if (typeof body !== "object" || body === null) return { ok: false, error: "invalid request body" };
  const b = body as Record<string, unknown>;

  const title = typeof b.title === "string" ? b.title.trim() : "";
  if (!title) return { ok: false, error: "title is required" };
  const titleError = capError(title, MAX_RUN_TITLE_LENGTH, "title");
  if (titleError) return { ok: false, error: titleError };

  // Distance and pace stay free text (intervals, multiple lengths allowed);
  // the meeting point label/address and description are capped short notes.
  const description = optionalText(b.description);
  const descriptionError = capError(description, MAX_RUN_DESCRIPTION_LENGTH, "description");
  if (descriptionError) return { ok: false, error: descriptionError };
  const meetingPointLabel = optionalText(b.meetingPointLabel);
  const labelError = capError(meetingPointLabel, MAX_RUN_MEETING_POINT_LENGTH, "meeting point label");
  if (labelError) return { ok: false, error: labelError };
  const meetingPointAddress = optionalText(b.meetingPointAddress);
  const addressError = capError(meetingPointAddress, MAX_RUN_MEETING_POINT_LENGTH, "meeting point address");
  if (addressError) return { ok: false, error: addressError };
  const distance = optionalText(b.distance);
  const distanceError = capError(distance, MAX_RUN_DISTANCE_LENGTH, "distance");
  if (distanceError) return { ok: false, error: distanceError };
  const pace = optionalText(b.pace);
  const paceError = capError(pace, MAX_RUN_PACE_LENGTH, "pace");
  if (paceError) return { ok: false, error: paceError };

  const date = typeof b.date === "string" ? b.date : "";
  const start = typeof b.startTime === "string" ? b.startTime : "";
  const end = typeof b.endTime === "string" ? b.endTime : "";

  const window = berlinRunWindow(date, start, end);
  if (!window) {
    if (!DATE_RE.test(date)) return { ok: false, error: "date must be a valid YYYY-MM-DD calendar date" };
    if (!TIME_RE.test(start) || !TIME_RE.test(end)) {
      return { ok: false, error: "startTime and endTime must be valid HH:MM times" };
    }
    if (end <= start) return { ok: false, error: "endTime must be after startTime" };
    // Valid formats but an impossible calendar date (e.g. 2027-02-30).
    return { ok: false, error: "date must be a valid YYYY-MM-DD calendar date" };
  }

  if (edition && (date < edition.startDate || date > edition.endDate)) {
    return { ok: false, error: `run date must be within the edition (${edition.startDate} – ${edition.endDate})` };
  }

  return {
    ok: true,
    run: { title, date, start, end, description, meetingPointLabel, meetingPointAddress, distance, pace },
    window,
  };
}
