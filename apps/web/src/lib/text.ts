import type { Edition, EditionStatus } from "@rundex/domain";
import { useI18n } from "../i18n";

// All user-facing date formatting and UI copy helpers. Date functions take an
// explicit locale so they can be used both inside and outside React components.
// String helpers that need translations use the i18n dictionaries via useI18n.

/** The rundex tagline. */
export function tagline(locale: string): string {
  return locale === "de" ? "gotta run 'em all" : "gotta run 'em all";
}

/** Edition heading with locale-aware date formatting (e.g. "Düsseldorf · 1. März – 31. März" in DE). */
export function editionHeading(edition: Edition, locale: string): string {
  const start = new Date(`${edition.startDate}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long" });
  const end = new Date(`${edition.endDate}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long" });
  return `${edition.city} · ${start} – ${end}`;
}

/** Edition lifecycle label; unknown statuses pass through unchanged. */
export function editionStatusLabel(status: string, locale: string): string {
  const labels: Record<string, Record<string, string>> = {
    de: { upcoming: "Bevorstehend", active: "Aktiv", ended: "Gesperrt" },
    en: { upcoming: "Upcoming", active: "Active", ended: "Locked" },
  };
  return labels[locale]?.[status] ?? status;
}

/** One-line explanation of the edition state for the UI ("" when unknown). */
export function editionStatusText(status: string, locale: string): string {
  const texts: Record<string, Record<string, string>> = {
    de: {
      upcoming: "Diese Edition hat noch nicht begonnen — die Laufclubs sind aufgeführt, aber keine Läufe sind aktiv.",
      active: "Diese Edition läuft — sammle einen Stempel von jedem Laufclub.",
      ended: "Diese Edition ist beendet — Checkliste und Abschlussstatus sind gesperrt.",
    },
    en: {
      upcoming: "This edition has not started yet — the run clubs are listed, but no runs are active.",
      active: "This edition is running — collect a stamp from every run club.",
      ended: "This edition has ended — the checklist and completion state are locked.",
    },
  };
  return texts[locale]?.[status] ?? "";
}

/** HH:MM–HH:MM local time window of a run, from its offset-aware ISO datetimes. */
export function timeWindow(startTime: string, endTime: string): string {
  return `${startTime.slice(11, 16)}–${endTime.slice(11, 16)}`;
}

/** Month short name + day number of a run date (YYYY-MM-DD), for run row date blocks. */
export function runDateParts(date: string, locale: string): { month: string; day: string } {
  const d = new Date(`${date}T12:00:00`);
  return {
    month: d.toLocaleDateString(locale, { month: "short" }).toUpperCase(),
    day: String(d.getDate()),
  };
}

/** Weekday name of a run date (e.g. "Saturday" / "Samstag"), for run-row details. */
export function runWeekday(date: string, locale: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(locale, { weekday: "short" });
}

/** Short collect date for dialog run choices (e.g. "Mar 6" / "6. März"). */
export function runShortDate(date: string, locale: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(locale, { month: "short", day: "numeric" });
}

/** Stamp collection date as shown on memento panels (e.g. "6 March 2027" / "6. März 2027"). */
export function stampCollectedDate(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
}

/** Long human date of a run (e.g. "Friday, March 6, 2027" / "Freitag, 6. März 2027"). */
export function runLongDate(date: string, locale: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(locale, {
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
export function authMessage(reason: string, locale: string): string {
  const messages: Record<string, Record<string, string>> = {
    de: {
      used: "Dieser magische Link wurde bereits verwendet — jeder Link funktioniert nur einmal. Fordere einen neuen an.",
      expired: "Dieser magische Link ist abgelaufen (Links sind ca. 15 Minuten gültig). Fordere einen neuen an.",
      invalid: "Dieser magische Link ist nicht gültig. Fordere einen neuen an.",
    },
    en: {
      used: "This magic link was already used — each link works once. Request a new one.",
      expired: "This magic link has expired (links are valid ~15 minutes). Request a new one.",
      invalid: "This magic link is not valid. Request a new one.",
    },
  };
  const lang = messages[locale] ?? messages.en;
  return lang[reason] ?? lang.invalid;
}
