import { describe, expect, it } from "vitest";
import { tagline, editionHeading, editionStatusLabel, editionStatusText, authMessage } from "../src/lib/text";

describe("placeholder UI text", () => {
  it("uses the rundex tagline", () => {
    expect(tagline("en")).toBe("gotta run 'em all");
    expect(tagline("de")).toBe("gotta run 'em all");
  });

  it("heads the current edition with city and locally formatted dates", () => {
    expect(
      editionHeading({ id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31" }, "en")
    ).toBe("Düsseldorf · March 1 – March 31");
    expect(
      editionHeading({ id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31" }, "de")
    ).toBe("Düsseldorf · 1. März – 31. März");
  });
});

describe("edition lifecycle labels (ticket #9)", () => {
  it("maps the edition status to the functional UI states upcoming / active / locked", () => {
    expect(editionStatusLabel("upcoming", "en")).toBe("Upcoming");
    expect(editionStatusLabel("active", "en")).toBe("Active");
    expect(editionStatusLabel("ended", "en")).toBe("Locked");
    expect(editionStatusLabel("upcoming", "de")).toBe("Bevorstehend");
    expect(editionStatusLabel("active", "de")).toBe("Aktiv");
    expect(editionStatusLabel("ended", "de")).toBe("Gesperrt");
  });

  it("explains each edition state", () => {
    expect(editionStatusText("upcoming", "en")).toContain("not started");
    expect(editionStatusText("active", "en")).toContain("running");
    expect(editionStatusText("ended", "en")).toContain("locked");
    expect(editionStatusText("upcoming", "de")).toContain("nicht begonnen");
    expect(editionStatusText("active", "de")).toContain("läuft");
    expect(editionStatusText("ended", "de")).toContain("gesperrt");
  });
});

describe("magic-link auth messages", () => {
  it("explains a used (single-use) link", () => {
    expect(authMessage("used", "en")).toContain("already used");
    expect(authMessage("used", "de")).toContain("bereits verwendet");
  });

  it("explains an expired link", () => {
    expect(authMessage("expired", "en")).toContain("expired");
    expect(authMessage("expired", "en")).toContain("15 minutes");
    expect(authMessage("expired", "de")).toContain("abgelaufen");
    expect(authMessage("expired", "de")).toContain("15 Minuten");
  });

  it("explains an invalid link", () => {
    expect(authMessage("invalid", "en")).toContain("not valid");
    expect(authMessage("anything-else", "en")).toContain("not valid");
    expect(authMessage("invalid", "de")).toContain("nicht gültig");
    expect(authMessage("anything-else", "de")).toContain("nicht gültig");
  });
});
