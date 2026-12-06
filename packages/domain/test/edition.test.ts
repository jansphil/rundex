import { describe, expect, it } from "vitest";
import { editionStatus, type Edition } from "../src/index";

// Edition vocabulary per GLOSSARY.md: Düsseldorf, 1–31 March 2027.
const march2027: Edition = {
  id: "edition-2027-03",
  city: "Düsseldorf",
  startDate: "2027-03-01",
  endDate: "2027-03-31",
};

describe("editionStatus", () => {
  it("is upcoming before the edition start date", () => {
    expect(editionStatus(march2027, new Date("2027-02-28T12:00:00+01:00"))).toBe("upcoming");
  });

  it("is active on the start date", () => {
    expect(editionStatus(march2027, new Date("2027-03-01T00:00:00+01:00"))).toBe("active");
  });

  it("is active during the edition", () => {
    expect(editionStatus(march2027, new Date("2027-03-15T18:30:00+01:00"))).toBe("active");
  });

  it("is active on the end date", () => {
    expect(editionStatus(march2027, new Date("2027-03-31T23:59:00+02:00"))).toBe("active");
  });

  it("is ended after the edition end date", () => {
    expect(editionStatus(march2027, new Date("2027-04-01T00:00:00+02:00"))).toBe("ended");
  });
});
