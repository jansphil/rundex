import { describe, expect, it } from "vitest";
import { resolveRunnerMapping, SESSION_TTL_MS, type RunnerAuthClaims } from "../src/index";

// Seam (spec issue #67, ticket #69): the pure Runner mapping rule — given
// verified Firebase token claims and the existing Runner lookup results,
// decide the outcome: resolve by firebase_uid first, else link by email only
// when verified, else create a new Runner. GLOSSARY.md: one verified email =
// one Runner; an unverified email claim never links (account-takeover guard).

interface RunnerFixture {
  id: string;
  email: string;
  firebaseUid: string | null;
}

const lena: RunnerFixture = { id: "runner-1", email: "lena@example.com", firebaseUid: "uid-lena" };

describe("resolveRunnerMapping", () => {
  it("resolves by firebase_uid first → that Runner", () => {
    const claims: RunnerAuthClaims = { uid: "uid-lena", email: "lena@example.com", emailVerified: true };
    const result = resolveRunnerMapping(claims, { byUid: lena, byEmail: null });
    expect(result).toEqual({ kind: "existing", runner: lena });
  });

  it("creates a new Runner when neither uid nor email matches", () => {
    const claims: RunnerAuthClaims = { uid: "uid-new", email: "new@example.com", emailVerified: true };
    const result = resolveRunnerMapping(claims, { byUid: null, byEmail: null });
    expect(result).toEqual({ kind: "create", email: "new@example.com" });
  });

  it("links by email when the email is verified → that Runner (caller backfills the uid)", () => {
    // Same person signing in via a different method (spec #67 story 7): the
    // verified email resolves to the same Runner, so Stamps never split.
    const claims: RunnerAuthClaims = { uid: "uid-new", email: "lena@example.com", emailVerified: true };
    const result = resolveRunnerMapping(claims, { byUid: null, byEmail: lena });
    expect(result).toEqual({ kind: "link", runner: lena });
  });

  it("never links an unverified email to an existing Runner (account-takeover guard)", () => {
    // Spec #67 story 8: someone registering lena's email without verifying it
    // must not land on her Runner — a new Runner is created instead.
    const claims: RunnerAuthClaims = { uid: "uid-attacker", email: "lena@example.com", emailVerified: false };
    const result = resolveRunnerMapping(claims, { byUid: null, byEmail: lena });
    expect(result).toEqual({ kind: "create", email: "lena@example.com" });
  });

  it("prefers the uid match over an email match", () => {
    const other: RunnerFixture = { id: "runner-2", email: "other@example.com", firebaseUid: null };
    const claims: RunnerAuthClaims = { uid: "uid-lena", email: "other@example.com", emailVerified: true };
    const result = resolveRunnerMapping(claims, { byUid: lena, byEmail: other });
    expect(result).toEqual({ kind: "existing", runner: lena });
  });
});

describe("auth TTLs", () => {
  it("sessions persist on the device for 30 days", () => {
    expect(SESSION_TTL_MS).toBe(30 * 24 * 60 * 60 * 1000);
  });
});
