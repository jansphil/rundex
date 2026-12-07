import type { Edition, EditionStatus } from "@rundex/domain";

export function tagline(): string {
  return "gotta run 'em all";
}

export function editionHeading(edition: Edition): string {
  return `${edition.city} · ${edition.startDate} – ${edition.endDate}`;
}

/**
 * Edition lifecycle UI copy (ticket #9): the functional UI states are
 * upcoming / active / locked (an ended edition is locked — stamps freeze).
 * One map per status so the label and the explanation can never drift.
 */
const EDITION_STATUS_UI: Record<EditionStatus, { label: string; text: string }> = {
  upcoming: {
    label: "Upcoming",
    text: "This edition has not started yet — the run clubs are listed, but no runs are active.",
  },
  active: {
    label: "Active",
    text: "This edition is running — collect a stamp from every run club.",
  },
  ended: {
    label: "Locked",
    text: "This edition has ended — the checklist and completion state are locked.",
  },
};

/** Edition lifecycle label; unknown statuses pass through unchanged. */
export function editionStatusLabel(status: string): string {
  return EDITION_STATUS_UI[status as EditionStatus]?.label ?? status;
}

/** One-line explanation of the edition state for the UI ("" when unknown). */
export function editionStatusText(status: string): string {
  return EDITION_STATUS_UI[status as EditionStatus]?.text ?? "";
}

/** HH:MM–HH:MM local time window of a run, from its offset-aware ISO datetimes. */
export function timeWindow(startTime: string, endTime: string): string {
  return `${startTime.slice(11, 16)}–${endTime.slice(11, 16)}`;
}

/** Clear message for the ?auth=... redirect reason after a magic-link verify. */
export function authMessage(reason: string): string {
  switch (reason) {
    case "used":
      return "This magic link was already used — each link works once. Request a new one.";
    case "expired":
      return "This magic link has expired (links are valid ~15 minutes). Request a new one.";
    case "invalid":
    default:
      return "This magic link is not valid. Request a new one.";
  }
}
