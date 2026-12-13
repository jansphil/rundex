import { describe, expect, it } from "vitest";
import {
  MAX_RUN_DESCRIPTION_LENGTH,
  MAX_RUN_DISTANCE_LENGTH,
  MAX_RUN_MEETING_POINT_LENGTH,
  MAX_RUN_PACE_LENGTH,
  MAX_RUN_TITLE_LENGTH,
  validateRunPayload,
} from "../src/index";

const edition = { startDate: "2027-03-01", endDate: "2027-03-31" };

const validBody = {
  title: "Morning run at the Rhine",
  date: "2027-03-06",
  startTime: "07:00",
  endTime: "09:00",
  description: "Easy 5k along the Rhine.",
  meetingPointLabel: "Rheinufer, Burgplatz",
  meetingPointAddress: "Burgplatz, 40213 Düsseldorf",
  distance: "5 km",
  pace: "6:00–7:00 min/km",
};

describe("validateRunPayload", () => {
  it("accepts a full valid payload and returns normalized fields plus the time window", () => {
    const result = validateRunPayload(validBody, edition);
    expect(result).toEqual({
      ok: true,
      run: {
        title: "Morning run at the Rhine",
        date: "2027-03-06",
        start: "07:00",
        end: "09:00",
        description: "Easy 5k along the Rhine.",
        meetingPointLabel: "Rheinufer, Burgplatz",
        meetingPointAddress: "Burgplatz, 40213 Düsseldorf",
        distance: "5 km",
        pace: "6:00–7:00 min/km",
      },
      window: { startTime: "2027-03-06T07:00:00+01:00", endTime: "2027-03-06T09:00:00+01:00" },
    });
  });

  it("trims fields and normalizes empty optional text to null", () => {
    const result = validateRunPayload(
      { ...validBody, title: "  Trimmed  ", description: "   ", meetingPointLabel: "", distance: "  ", pace: "" },
      edition
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.run.title).toBe("Trimmed");
      expect(result.run.description).toBeNull();
      expect(result.run.meetingPointLabel).toBeNull();
      expect(result.run.distance).toBeNull();
      expect(result.run.pace).toBeNull();
    }
  });

  it("accepts a minimal payload with only the required fields", () => {
    const result = validateRunPayload({ title: "Run", date: "2027-03-06", startTime: "07:00", endTime: "09:00" }, edition);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.run.description).toBeNull();
      expect(result.run.meetingPointAddress).toBeNull();
    }
  });

  it("rejects a non-object body", () => {
    expect(validateRunPayload(null, edition)).toEqual({ ok: false, error: "invalid request body" });
    expect(validateRunPayload("nope", edition).ok).toBe(false);
  });

  it("rejects a missing or blank title with a field-specific message", () => {
    expect(validateRunPayload({ ...validBody, title: "" }, edition)).toEqual({ ok: false, error: "title is required" });
    expect(validateRunPayload({ ...validBody, title: "   " }, edition)).toEqual({ ok: false, error: "title is required" });
  });

  it("enforces the title length cap", () => {
    const atCap = validateRunPayload({ ...validBody, title: "x".repeat(MAX_RUN_TITLE_LENGTH) }, edition);
    expect(atCap.ok).toBe(true);
    const over = validateRunPayload({ ...validBody, title: "x".repeat(MAX_RUN_TITLE_LENGTH + 1) }, edition);
    expect(over).toEqual({ ok: false, error: `title must be at most ${MAX_RUN_TITLE_LENGTH} characters` });
  });

  it("enforces the description length cap (UTF-16 code units, GLOSSARY: max 200)", () => {
    const atCap = validateRunPayload({ ...validBody, description: "x".repeat(MAX_RUN_DESCRIPTION_LENGTH) }, edition);
    expect(atCap.ok).toBe(true);
    const over = validateRunPayload({ ...validBody, description: "x".repeat(MAX_RUN_DESCRIPTION_LENGTH + 1) }, edition);
    expect(over).toEqual({ ok: false, error: `description must be at most ${MAX_RUN_DESCRIPTION_LENGTH} characters` });
  });

  it("enforces the meeting point label and address caps", () => {
    const labelOver = validateRunPayload(
      { ...validBody, meetingPointLabel: "x".repeat(MAX_RUN_MEETING_POINT_LENGTH + 1) },
      edition
    );
    expect(labelOver).toEqual({ ok: false, error: `meeting point label must be at most ${MAX_RUN_MEETING_POINT_LENGTH} characters` });
    const addressOver = validateRunPayload(
      { ...validBody, meetingPointAddress: "x".repeat(MAX_RUN_MEETING_POINT_LENGTH + 1) },
      edition
    );
    expect(addressOver).toEqual({ ok: false, error: `meeting point address must be at most ${MAX_RUN_MEETING_POINT_LENGTH} characters` });
  });

  it("enforces the distance and pace caps (free text, intervals allowed)", () => {
    expect(validateRunPayload({ ...validBody, distance: "5 or 10 km" }, edition).ok).toBe(true);
    expect(validateRunPayload({ ...validBody, distance: "x".repeat(MAX_RUN_DISTANCE_LENGTH + 1) }, edition)).toEqual({
      ok: false,
      error: `distance must be at most ${MAX_RUN_DISTANCE_LENGTH} characters`,
    });
    expect(validateRunPayload({ ...validBody, pace: "x".repeat(MAX_RUN_PACE_LENGTH + 1) }, edition)).toEqual({
      ok: false,
      error: `pace must be at most ${MAX_RUN_PACE_LENGTH} characters`,
    });
  });

  it("rejects malformed dates and times with field-specific messages", () => {
    expect(validateRunPayload({ ...validBody, date: "06.03.2027" }, edition)).toEqual({
      ok: false,
      error: "date must be a valid YYYY-MM-DD calendar date",
    });
    expect(validateRunPayload({ ...validBody, startTime: "25:00" }, edition)).toEqual({
      ok: false,
      error: "startTime and endTime must be valid HH:MM times",
    });
    expect(validateRunPayload({ ...validBody, endTime: "06:00" }, edition)).toEqual({
      ok: false,
      error: "endTime must be after startTime",
    });
  });

  it("requires title, date, startTime and endTime", () => {
    const { title: _t, ...noTitle } = validBody;
    expect(validateRunPayload(noTitle, edition)).toEqual({ ok: false, error: "title is required" });
    const { date: _d, ...noDate } = validBody;
    expect(validateRunPayload(noDate, edition)).toEqual({ ok: false, error: "date must be a valid YYYY-MM-DD calendar date" });
  });

  describe("edition window", () => {
    it("accepts runs on the edition's first and last day", () => {
      expect(validateRunPayload({ ...validBody, date: "2027-03-01" }, edition).ok).toBe(true);
      expect(validateRunPayload({ ...validBody, date: "2027-03-31" }, edition).ok).toBe(true);
    });

    it("rejects a run before or after the edition, judged by the start date", () => {
      expect(validateRunPayload({ ...validBody, date: "2027-02-28" }, edition)).toEqual({
        ok: false,
        error: "run date must be within the edition (2027-03-01 – 2027-03-31)",
      });
      expect(validateRunPayload({ ...validBody, date: "2027-04-01" }, edition)).toEqual({
        ok: false,
        error: "run date must be within the edition (2027-03-01 – 2027-03-31)",
      });
    });

    it("allows a run starting on the last edition day even late at night", () => {
      expect(validateRunPayload({ ...validBody, date: "2027-03-31", startTime: "23:00", endTime: "23:59" }, edition).ok).toBe(true);
    });

    it("skips the edition check when no edition is given", () => {
      expect(validateRunPayload({ ...validBody, date: "2027-04-01" }).ok).toBe(true);
    });
  });
});
