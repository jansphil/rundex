// Pure domain logic for rundex. Vocabulary follows GLOSSARY.md.

export { hashClubPassword, verifyClubPassword } from "./password";
export { berlinRunWindow, type RunWindow } from "./time";

export interface Edition {
  id: string;
  city: string;
  /** ISO date (YYYY-MM-DD), interpreted in Europe/Berlin. */
  startDate: string;
  /** ISO date (YYYY-MM-DD), interpreted in Europe/Berlin. */
  endDate: string;
}

export type EditionStatus = "upcoming" | "active" | "ended";

const berlinDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Calendar date of `now` in Europe/Berlin as YYYY-MM-DD. */
export function berlinDate(now: Date): string {
  return berlinDateFormat.format(now);
}

/**
 * Lifecycle of an Edition: "upcoming" before its start date, "active" from
 * start to end date (inclusive), "ended" after the end date — stamps lock.
 */
export function editionStatus(edition: Edition, now: Date): EditionStatus {
  const today = berlinDate(now);
  if (today < edition.startDate) return "upcoming";
  if (today > edition.endDate) return "ended";
  return "active";
}
