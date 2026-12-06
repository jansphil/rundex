import { describe, expect, it } from "vitest";
import { isEditionComplete } from "../src/index";

// Pure domain logic for the runner's checklist (ticket #7): an Edition is
// complete for a Runner when their collected Stamps cover every Run Club of
// the Edition (and there is at least one club).

describe("isEditionComplete", () => {
  it("is false while any club is still missing", () => {
    expect(isEditionComplete(0, 5)).toBe(false);
    expect(isEditionComplete(4, 5)).toBe(false);
  });

  it("is true when the stamp count reaches the club count", () => {
    expect(isEditionComplete(5, 5)).toBe(true);
  });

  it("is false for an edition with no clubs (nothing to collect)", () => {
    expect(isEditionComplete(0, 0)).toBe(false);
  });
});
