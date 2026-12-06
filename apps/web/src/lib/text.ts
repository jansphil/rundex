import type { Edition } from "@rundex/domain";

export function tagline(): string {
  return "gotta run 'em all";
}

export function editionHeading(edition: Edition): string {
  return `${edition.city} · ${edition.startDate} – ${edition.endDate}`;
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
