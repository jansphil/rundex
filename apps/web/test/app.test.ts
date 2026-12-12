import { describe, expect, it } from "vitest";
import { tagline, editionHeading, editionStatusLabel, editionStatusText, authMessage } from "../src/lib/text";

describe("placeholder UI text", () => {
  it("uses the rundex tagline", () => {
    expect(tagline()).toBe("gotta run 'em all");
  });

  it("heads the current edition with city and locally formatted dates", () => {
    expect(
      editionHeading({ id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31" })
    ).toBe("Düsseldorf · March 1 – March 31");
  });
});

describe("edition lifecycle labels (ticket #9)", () => {
  it("maps the edition status to the functional UI states upcoming / active / locked", () => {
    expect(editionStatusLabel("upcoming")).toBe("Upcoming");
    expect(editionStatusLabel("active")).toBe("Active");
    expect(editionStatusLabel("ended")).toBe("Locked");
  });

  it("explains each edition state", () => {
    expect(editionStatusText("upcoming")).toContain("not started");
    expect(editionStatusText("active")).toContain("running");
    expect(editionStatusText("ended")).toContain("locked");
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
