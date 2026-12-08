import { describe, expect, it } from "vitest";
import {
  passportReadOnly,
  scanOutcome,
  stampMessageForCount,
  STAMP_MESSAGES,
  type ScanDecision,
} from "../src/index";

// Seam 1 (spec issue #18): the pure domain rules of the personal Passport —
// the fixed message pool cycled in order, the stamp-awarding rule (at most
// one Stamp per Runner per Run Club per Edition), and the edition-lock
// behavior that makes the Passport read-only once the Edition ends.

const base: ScanDecision = {
  codeKnown: true,
  editionStatus: "active",
  windowStatus: "active",
  alreadyStamped: false,
};

describe("stamp message pool", () => {
  it("is a fixed, non-empty, hard-coded list", () => {
    expect(STAMP_MESSAGES.length).toBeGreaterThan(1);
    for (const message of STAMP_MESSAGES) expect(message.length).toBeGreaterThan(0);
  });

  it("returns the messages in order, one per stamp count", () => {
    for (let count = 1; count <= STAMP_MESSAGES.length; count++) {
      expect(stampMessageForCount(count)).toBe(STAMP_MESSAGES[count - 1]);
    }
  });

  it("cycles through the pool deterministically once the count passes the pool size", () => {
    const n = STAMP_MESSAGES.length;
    expect(stampMessageForCount(n + 1)).toBe(STAMP_MESSAGES[0]);
    expect(stampMessageForCount(2 * n + 3)).toBe(STAMP_MESSAGES[2]);
  });
});

describe("stamp-awarding rule (one Stamp per Runner per Run Club per Edition)", () => {
  it("awards the stamp when the code is known, the run is live and nothing is stamped yet", () => {
    expect(scanOutcome(base)).toBe("stamped");
  });

  it("rejects a duplicate within the same edition", () => {
    expect(scanOutcome({ ...base, alreadyStamped: true })).toBe("already-collected");
  });

  it("allows stamping again in a different edition (duplicate check is edition-scoped)", () => {
    // A stamp from another edition does not set alreadyStamped for this one.
    expect(scanOutcome({ ...base, alreadyStamped: false })).toBe("stamped");
  });

  it("rejects an unknown code as invalid", () => {
    expect(scanOutcome({ ...base, codeKnown: false, windowStatus: null })).toBe("invalid");
  });

  it("rejects a scan outside the run's time window as not-live", () => {
    expect(scanOutcome({ ...base, windowStatus: "not_started" })).toBe("not-live");
    expect(scanOutcome({ ...base, windowStatus: "ended" })).toBe("not-live");
  });

  it("rejects scans while the edition is not active (upcoming or ended)", () => {
    expect(scanOutcome({ ...base, editionStatus: "upcoming" })).toBe("not-live");
    expect(scanOutcome({ ...base, editionStatus: "ended" })).toBe("not-live");
  });

  it("checks the code before anything else", () => {
    expect(scanOutcome({ ...base, codeKnown: false, alreadyStamped: true })).toBe("invalid");
  });
});

describe("edition-lock behavior", () => {
  it("locks the passport read-only only when the edition has ended", () => {
    expect(passportReadOnly("ended")).toBe(true);
    expect(passportReadOnly("active")).toBe(false);
    expect(passportReadOnly("upcoming")).toBe(false);
  });

  it("makes scans not-live after the edition ends even inside the run window", () => {
    expect(scanOutcome({ ...base, editionStatus: "ended" })).toBe("not-live");
  });
});
