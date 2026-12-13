import { describe, expect, it } from "vitest";
import { berlinDateOfIso, berlinRunWindow, runWindowStatus } from "../src/index";

describe("berlinRunWindow", () => {
  it("interprets date and times in Europe/Berlin (CET, UTC+1, before the March 2027 DST switch)", () => {
    const window = berlinRunWindow("2027-03-06", "07:00", "09:00");
    expect(window).toEqual({
      startTime: "2027-03-06T07:00:00+01:00",
      endTime: "2027-03-06T09:00:00+01:00",
    });
  });

  it("uses CEST (UTC+2) after the DST switch on 2027-03-28", () => {
    const window = berlinRunWindow("2027-03-29", "18:30", "20:00");
    expect(window).toEqual({
      startTime: "2027-03-29T18:30:00+02:00",
      endTime: "2027-03-29T20:00:00+02:00",
    });
  });

  it("handles the DST switch day itself", () => {
    const window = berlinRunWindow("2027-03-28", "01:30", "04:00");
    expect(window).not.toBeNull();
    // 02:00–03:00 does not exist locally on that day; the window must still
    // be a valid, ordered pair of instants.
    expect(Date.parse(window!.endTime)).toBeGreaterThan(Date.parse(window!.startTime));
  });

  it("rejects an end time before or equal to the start time", () => {
    expect(berlinRunWindow("2027-03-06", "09:00", "07:00")).toBeNull();
    expect(berlinRunWindow("2027-03-06", "07:00", "07:00")).toBeNull();
  });

  it("rejects malformed dates and times", () => {
    expect(berlinRunWindow("06.03.2027", "07:00", "09:00")).toBeNull();
    expect(berlinRunWindow("2027-03-06", "7:00", "09:00")).toBeNull();
    expect(berlinRunWindow("2027-03-06", "24:00", "09:00")).toBeNull();
    expect(berlinRunWindow("2027-03-06", "07:00", "09:60")).toBeNull();
  });

  it("rejects impossible calendar dates", () => {
    expect(berlinRunWindow("2027-02-30", "07:00", "09:00")).toBeNull();
  });
});

describe("runWindowStatus", () => {
  const window = { startTime: "2027-03-06T07:00:00+01:00", endTime: "2027-03-06T09:00:00+01:00" };
  const at = (iso: string) => new Date(iso);

  it("is not_started one second before the start", () => {
    expect(runWindowStatus(window, at("2027-03-06T06:59:59+01:00"))).toBe("not_started");
  });

  it("is active exactly at the start time", () => {
    expect(runWindowStatus(window, at("2027-03-06T07:00:00+01:00"))).toBe("active");
  });

  it("is active inside the window", () => {
    expect(runWindowStatus(window, at("2027-03-06T08:00:00+01:00"))).toBe("active");
  });

  it("is ended after the end time", () => {
    expect(runWindowStatus(window, at("2027-03-06T09:00:01+01:00"))).toBe("ended");
  });
});

describe("berlinDateOfIso", () => {
  it("derives the Europe/Berlin calendar date of a run's start instant", () => {
    expect(berlinDateOfIso("2027-03-06T07:00:00+01:00")).toBe("2027-03-06");
  });

  it("converts UTC instants across the Berlin offset (incl. DST)", () => {
    // 2027-03-28T22:30:00Z is already 2027-03-29 in Berlin (CEST, UTC+2 after the DST switch).
    expect(berlinDateOfIso("2027-03-28T22:30:00Z")).toBe("2027-03-29");
    expect(berlinDateOfIso("2027-03-28T21:30:00Z")).toBe("2027-03-28");
  });
});
