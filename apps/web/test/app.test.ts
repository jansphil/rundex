import { describe, expect, it } from "vitest";
import stylesheet from "../src/style.css?raw";
import { tagline, editionHeading, editionStatusLabel, editionStatusText, authMessage, validateEmail, clubDescription } from "../src/lib/text";

describe("placeholder UI text", () => {
  it("uses the rundex tagline", () => {
    expect(tagline("en")).toBe("gotta run 'em all");
    expect(tagline("de")).toBe("gotta run 'em all");
  });

  it("heads the current edition with city and locally formatted dates", () => {
    // Same-month ranges collapse the repeated month (critique F9).
    expect(
      editionHeading({ id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31" }, "en")
    ).toBe("Düsseldorf · March 1–31");
    expect(
      editionHeading({ id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31" }, "de")
    ).toBe("Düsseldorf · 1.–31. März");
  });

  it("keeps the full date form when the range spans two months", () => {
    expect(
      editionHeading({ id: "edition-x", city: "Düsseldorf", startDate: "2027-03-25", endDate: "2027-04-05" }, "en")
    ).toBe("Düsseldorf · March 25 – April 5");
    expect(
      editionHeading({ id: "edition-x", city: "Düsseldorf", startDate: "2027-03-25", endDate: "2027-04-05" }, "de")
    ).toBe("Düsseldorf · 25. März – 5. April");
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

describe("signup email validation (critique F10)", () => {
  it("requires an email address", () => {
    expect(validateEmail("")).toBe("auth.emailRequired");
    expect(validateEmail("   ")).toBe("auth.emailRequired");
  });

  it("rejects malformed addresses", () => {
    expect(validateEmail("not-an-email")).toBe("auth.emailInvalid");
    expect(validateEmail("a@b")).toBe("auth.emailInvalid");
    expect(validateEmail("a b@example.com")).toBe("auth.emailInvalid");
    expect(validateEmail("runner@example")).toBe("auth.emailInvalid");
  });

  it("accepts a well-formed address", () => {
    expect(validateEmail("runner@example.com")).toBeNull();
    expect(validateEmail("  runner@example.com  ")).toBeNull();
  });
});

describe("club card contrast guard (critique F1 regression check)", () => {
  it("declares an explicit text color on .club-row so names never inherit a dark section's white", () => {
    const block = stylesheet.match(/\.club-row\s*\{[^}]*\}/)?.[0] ?? "";
    expect(block).toContain("color: var(--text)");
    expect(block).not.toContain("color: inherit");
  });
});

describe("localized club descriptions (critique F16)", () => {
  const club = { description: "Morning runs along the Rhine.", descriptionDe: "Morgenläufe entlang des Rheins." };

  it("shows the German description in the German UI", () => {
    expect(clubDescription(club, "de")).toEqual({ text: "Morgenläufe entlang des Rheins." });
  });

  it("falls back to the default description with a language tag in the German UI", () => {
    expect(clubDescription({ description: "Morning runs along the Rhine." }, "de")).toEqual({
      text: "Morning runs along the Rhine.",
      lang: "en",
    });
  });

  it("shows the default description in the English UI", () => {
    expect(clubDescription(club, "en")).toEqual({ text: "Morning runs along the Rhine." });
  });
});

describe("Firebase auth error messages (ticket #73)", () => {
  it("maps an invalid email address", () => {
    expect(authMessage("auth/invalid-email", "en")).toContain("doesn’t look right");
    expect(authMessage("auth/invalid-email", "de")).toContain("sieht nicht richtig aus");
  });

  it("maps a disabled account", () => {
    expect(authMessage("auth/user-disabled", "en")).toContain("disabled");
    expect(authMessage("auth/user-disabled", "de")).toContain("deaktiviert");
  });

  it("maps a closed sign-in popup", () => {
    expect(authMessage("auth/popup-closed-by-user", "en")).toContain("popup was closed");
    expect(authMessage("auth/popup-closed-by-user", "de")).toContain("Anmeldefenster");
  });

  it("maps a network failure", () => {
    expect(authMessage("auth/network-request-failed", "en")).toContain("Network error");
    expect(authMessage("auth/network-request-failed", "de")).toContain("Netzwerkfehler");
  });

  it("maps too many attempts", () => {
    expect(authMessage("auth/too-many-requests", "en")).toContain("Too many attempts");
    expect(authMessage("auth/too-many-requests", "de")).toContain("Zu viele Versuche");
  });

  it("maps an expired email sign-in link", () => {
    expect(authMessage("auth/expired-action-code", "en")).toContain("expired");
    expect(authMessage("auth/expired-action-code", "de")).toContain("abgelaufen");
  });

  it("maps an invalid email sign-in link", () => {
    expect(authMessage("auth/invalid-action-code", "en")).toContain("not valid");
    expect(authMessage("auth/invalid-action-code", "de")).toContain("nicht gültig");
  });

  it("maps a missing email when completing email-link sign-in", () => {
    expect(authMessage("auth/missing-email", "en")).toContain("email address");
    expect(authMessage("auth/missing-email", "de")).toContain("E-Mail-Adresse");
  });

  it("maps the takeover-guard refusal (email already registered, not verified)", () => {
    // POST /api/auth/session answers 403 { error: "email_not_verified" } when
    // an unverified email matches an existing Runner (spec #67 story 8,
    // review fix) — distinct from a generic invalid-token failure.
    expect(authMessage("email_not_verified", "en")).toContain("already registered");
    expect(authMessage("email_not_verified", "en")).toContain("same sign-in method");
    expect(authMessage("email_not_verified", "de")).toContain("bereits registriert");
  });

  it("falls back to a generic sign-in failure for unknown or empty codes", () => {
    expect(authMessage("auth/something-else", "en")).toContain("Sign-in failed");
    expect(authMessage("", "en")).toContain("Sign-in failed");
    expect(authMessage("auth/something-else", "de")).toContain("fehlgeschlagen");
    expect(authMessage("", "de")).toContain("fehlgeschlagen");
  });
});
