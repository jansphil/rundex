import { describe, expect, it } from "vitest";
import { tagline, editionHeading, authMessage } from "../src/lib/text";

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

describe("magic-link auth messages", () => {
  it("explains a used (single-use) link", () => {
    expect(authMessage("used")).toContain("already used");
  });

  it("explains an expired link", () => {
    expect(authMessage("expired")).toContain("expired");
    expect(authMessage("expired")).toContain("15 minutes");
  });

  it("explains an invalid link", () => {
    expect(authMessage("invalid")).toContain("not valid");
    expect(authMessage("anything-else")).toContain("not valid");
  });
});
