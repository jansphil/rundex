import { EMAIL_PATTERN, type Edition, type EditionStatus } from "@rundex/domain";
import { useI18n } from "../i18n";

// All user-facing date formatting and UI copy helpers. Date functions take an
// explicit locale so they can be used both inside and outside React components.
// String helpers that need translations use the i18n dictionaries via useI18n.

/** The rundex tagline. */
export function tagline(locale: string): string {
  return locale === "de" ? "gotta run 'em all" : "gotta run 'em all";
}

/** Edition heading with locale-aware date formatting (e.g. "Düsseldorf · 1.–31. März" in DE). */
export function editionHeading(edition: Edition, locale: string): string {
  const start = new Date(`${edition.startDate}T12:00:00`);
  const end = new Date(`${edition.endDate}T12:00:00`);
  // Same-month ranges collapse the repeated month: "March 1–31" / "1.–31. März".
  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    const month = start.toLocaleDateString(locale, { month: "long" });
    const range =
      locale === "de"
        ? `${start.getDate()}.–${end.getDate()}. ${month}`
        : `${month} ${start.getDate()}–${end.getDate()}`;
    return `${edition.city} · ${range}`;
  }
  const startText = start.toLocaleDateString(locale, { day: "numeric", month: "long" });
  const endText = end.toLocaleDateString(locale, { day: "numeric", month: "long" });
  return `${edition.city} · ${startText} – ${endText}`;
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

/**
 * Signup email validation (critique F10): localized inline errors replace the
 * browser-native validation bubbles, which arrive in the browser's locale.
 * Returns the i18n message key for the problem, or null when the address is
 * well-formed. The shape check is the domain's shared EMAIL_PATTERN.
 */
export function validateEmail(email: string): "auth.emailRequired" | "auth.emailInvalid" | null {
  const trimmed = email.trim();
  if (!trimmed) return "auth.emailRequired";
  return EMAIL_PATTERN.test(trimmed) ? null : "auth.emailInvalid";
}

/**
 * Localized club description (critique F16): the German UI shows descriptionDe
 * when present; otherwise the default description is tagged with its language
 * so assistive technology reads it correctly.
 */
export function clubDescription(
  club: { description: string; descriptionDe?: string | null },
  locale: string
): { text: string; lang?: string } {
  if (locale === "de") {
    return club.descriptionDe ? { text: club.descriptionDe } : { text: club.description, lang: "en" };
  }
  return { text: club.description };
}

/**
 * Localized message for a Firebase Auth error code (ticket #73, spec #67):
 * the SPA maps common `auth/...` codes to bilingual copy. Server error codes
 * from the API (e.g. "email_not_verified" from a refused session exchange at
 * POST /api/auth/session) are mapped too — api.ts carries them on the thrown
 * error's `code`, which firebaseErrorCode reads. Unknown or empty codes fall
 * back to a generic sign-in failure. The old verify-redirect reasons no
 * longer exist.
 */
export function authMessage(code: string, locale: string): string {
  const messages: Record<string, Record<string, string>> = {
    de: {
      "auth/invalid-email": "Diese E-Mail-Adresse sieht nicht richtig aus — prüfe auf Tippfehler.",
      "auth/user-disabled": "Dieses Konto wurde deaktiviert — melde dich bei Paobu.",
      "auth/popup-closed-by-user": "Das Anmeldefenster wurde geschlossen — versuche es erneut.",
      "auth/network-request-failed": "Netzwerkfehler — versuche es erneut.",
      "auth/too-many-requests": "Zu viele Versuche — warte einen Moment und versuche es erneut.",
      "auth/expired-action-code": "Dieser Anmeldelink ist abgelaufen. Fordere einen neuen an.",
      "auth/invalid-action-code": "Dieser Anmeldelink ist nicht gültig. Fordere einen neuen an.",
      "auth/missing-email": "Bitte gib deine E-Mail-Adresse ein, um die Anmeldung abzuschließen.",
      // Session-exchange refusal (POST /api/auth/session, spec #67 story 8):
      // the email is already registered but the token's email claim is
      // unverified, so the worker refuses to link it (403 email_not_verified).
      email_not_verified:
        "Diese E-Mail-Adresse ist bereits registriert, aber nicht bestätigt. Bitte melde dich mit derselben Anmeldemethode an wie zuvor.",
      fallback: "Die Anmeldung ist fehlgeschlagen — bitte versuche es erneut.",
    },
    en: {
      "auth/invalid-email": "That email address doesn’t look right — check for a typo.",
      "auth/user-disabled": "This account has been disabled — contact Paobu.",
      "auth/popup-closed-by-user": "The sign-in popup was closed — please try again.",
      "auth/network-request-failed": "Network error — try again.",
      "auth/too-many-requests": "Too many attempts — wait a moment and try again.",
      "auth/expired-action-code": "This sign-in link has expired. Request a new one.",
      "auth/invalid-action-code": "This sign-in link is not valid. Request a new one.",
      "auth/missing-email": "Please enter your email address to complete sign-in.",
      // Session-exchange refusal (POST /api/auth/session, spec #67 story 8):
      // the email is already registered but the token's email claim is
      // unverified, so the worker refuses to link it (403 email_not_verified).
      email_not_verified:
        "This email address is already registered but not verified. Please use the same sign-in method you used before.",
      fallback: "Sign-in failed — please try again.",
    },
  };
  const lang = messages[locale] ?? messages.en;
  return lang[code] ?? lang.fallback;
}
