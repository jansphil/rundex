import type { Edition } from "@rundex/domain";

export function tagline(): string {
  return "gotta run 'em all";
}

export function editionHeading(edition: Edition): string {
  return `${edition.city} · ${edition.startDate} – ${edition.endDate}`;
}

/**
 * Edition lifecycle label (ticket #9): the functional UI states are
 * upcoming / active / locked (an ended edition is locked — stamps freeze).
 */
export function editionStatusLabel(status: string): string {
  switch (status) {
    case "upcoming":
      return "Upcoming";
    case "active":
      return "Active";
    case "ended":
      return "Locked";
    default:
      return status;
  }
}

/** One-line explanation of the edition state for the UI. */
export function editionStatusText(status: string): string {
  switch (status) {
    case "upcoming":
      return "This edition has not started yet — the run clubs are listed, but no runs are active.";
    case "active":
      return "This edition is running — collect a stamp from every run club.";
    case "ended":
      return "This edition has ended — the checklist and completion state are locked.";
    default:
      return "";
  }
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
