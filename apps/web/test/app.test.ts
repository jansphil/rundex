import { describe, expect, it } from "vitest";
import { tagline, editionHeading } from "../src/lib/text";

describe("placeholder UI text", () => {
  it("uses the rundex tagline", () => {
    expect(tagline()).toBe("gotta run 'em all");
  });

  it("heads the current edition with city and dates", () => {
    expect(
      editionHeading({ id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31" })
    ).toBe("Düsseldorf · 2027-03-01 – 2027-03-31");
  });
});
