// Europe/Berlin time handling for Run windows (all run times are interpreted
// in Europe/Berlin — see spec issue #1 and GLOSSARY.md).

const berlinFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Offset of Europe/Berlin from UTC at the given instant, in minutes. */
function berlinOffsetMinutes(at: Date): number {
  const parts = berlinFormat.formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - at.getTime()) / 60000);
}

function berlinPartsOf(at: Date): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of berlinFormat.formatToParts(at)) out[p.type] = p.value;
  return out;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface RunWindow {
  /** ISO 8601 datetime with the Europe/Berlin UTC offset, e.g. 2027-03-06T07:00:00+01:00 */
  startTime: string;
  endTime: string;
}

/**
 * Combines a run's calendar date with its start/end times (HH:MM, local
 * Europe/Berlin) into ISO datetimes. Returns null when the inputs are
 * malformed or the window is empty/inverted.
 */
export function berlinRunWindow(date: string, start: string, end: string): RunWindow | null {
  if (!DATE_RE.test(date) || !TIME_RE.test(start) || !TIME_RE.test(end)) return null;
  const [year, month, day] = date.split("-").map(Number);

  const toIso = (time: string): string | null => {
    const [hour, minute] = time.split(":").map(Number);
    const guessUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
    // Two passes settle the UTC offset across DST transitions.
    const offset = berlinOffsetMinutes(new Date(guessUtc - berlinOffsetMinutes(new Date(guessUtc)) * 60000));
    const utcMs = guessUtc - offset * 60000;
    const parts = berlinPartsOf(new Date(utcMs));
    // Reject impossible calendar dates (e.g. 2027-02-30) via round-trip.
    if (
      parts.year !== String(year) ||
      parts.month !== String(month).padStart(2, "0") ||
      parts.day !== String(day).padStart(2, "0")
    ) {
      return null;
    }
    const sign = offset < 0 ? "-" : "+";
    const abs = Math.abs(offset);
    const offsetStr = `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offsetStr}`;
  };

  const startTime = toIso(start);
  const endTime = toIso(end);
  if (!startTime || !endTime) return null;
  if (Date.parse(endTime) <= Date.parse(startTime)) return null;
  return { startTime, endTime };
}

export type RunWindowStatus = "not_started" | "active" | "ended";

/**
 * Where `now` falls inside a Run's window (start–end, Europe/Berlin, enforced
 * server-side): the QR is valid from the start time (inclusive) until the
 * end time (exclusive).
 */
export function runWindowStatus(window: { startTime: string; endTime: string }, now: Date): RunWindowStatus {
  const t = now.getTime();
  if (t < Date.parse(window.startTime)) return "not_started";
  if (t >= Date.parse(window.endTime)) return "ended";
  return "active";
}
