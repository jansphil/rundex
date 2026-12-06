import type { Edition } from "@rundex/domain";

export function tagline(): string {
  return "gotta run 'em all";
}

export function editionHeading(edition: Edition): string {
  return `${edition.city} · ${edition.startDate} – ${edition.endDate}`;
}
