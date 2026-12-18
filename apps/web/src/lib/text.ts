import type { Edition, EditionStatus } from "@rundex/domain";

export function tagline(): string {
  return "gotta run 'em all";
}

export function editionHeading(edition: Edition): string {
  // Local date formatting (not raw ISO): e.g. "Düsseldorf · March 1 – March 31".
  const start = new Date(`${edition.startDate}T12:00:00`).toLocaleDateString("en", { day: "numeric", month: "long" });
  const end = new Date(`${edition.endDate}T12:00:00`).toLocaleDateString("en", { day: "numeric", month: "long" });
  return `${edition.city} · ${start} – ${end}`;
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

/** Month short name + day number of a run date (YYYY-MM-DD), for run row date blocks. */
export function runDateParts(date: string): { month: string; day: string } {
  const d = new Date(`${date}T12:00:00`);
  return {
    month: d.toLocaleDateString("en", { month: "short" }).toUpperCase(),
    day: String(d.getDate()),
  };
}

/** Weekday name of a run date (e.g. "Saturday"), for prototype run-row details. */
export function runWeekday(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en", { weekday: "short" });
}

/** Short collect date for dialog run choices (e.g. "Mar 6"). */
export function runShortDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" });
}

/** Stamp collection date as shown on memento panels (e.g. "6 March 2027"). */
export function stampCollectedDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
}

/** Long human date of a run (e.g. "Friday, March 6, 2027") from its YYYY-MM-DD date. */
export function runLongDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Map links for a meeting point. The concrete address is preferred; the
 * free-text label is the fallback when no address was set.
 */
export function mapQuery(meetingPointAddress: string | null, meetingPointLabel: string | null): string {
  return (meetingPointAddress ?? meetingPointLabel ?? "").trim();
}

/** Google Maps search URL for a meeting point query (address or label). */
export function googleMapsUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Apple Maps URL for a meeting point query (address or label). */
export function appleMapsUrl(query: string): string {
  return `https://maps.apple.com/?q=${encodeURIComponent(query)}`;
}

/**
 * Render guard for Social Links: their URLs are written directly in the
 * database, bypassing any API validation, so only http(s) values may become
 * hrefs — a schemeless or javascript: value renders nothing instead of a
 * broken or dangerous link.
 */
export function safeExternalUrl(url: string | null | undefined): string | null {
  const trimmed = url?.trim() ?? "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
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
