import { describe, expect, it } from "vitest";
import { MAGIC_LINK_TTL_MS, SESSION_TTL_MS, magicLinkStatus, type MagicLink } from "../src/index";

// Magic links are single-use and valid ~15 minutes (spec issue #1, ticket #3).
const link: MagicLink = {
  tokenHash: "hash",
  email: "lena@example.com",
  createdAt: "2027-03-06T08:00:00.000Z",
  expiresAt: new Date(Date.parse("2027-03-06T08:00:00.000Z") + MAGIC_LINK_TTL_MS).toISOString(),
  usedAt: null,
};

describe("magicLinkStatus", () => {
  it("is ok for an unused link within its validity window", () => {
    expect(magicLinkStatus(link, new Date("2027-03-06T08:10:00.000Z"))).toBe("ok");
  });

  it("is ok at the last millisecond before expiry", () => {
    expect(magicLinkStatus(link, new Date(Date.parse(link.expiresAt) - 1))).toBe("ok");
  });

  it("is expired once the validity window (~15 min) has passed", () => {
    expect(magicLinkStatus(link, new Date(link.expiresAt))).toBe("expired");
    expect(magicLinkStatus(link, new Date("2027-03-06T08:15:01.000Z"))).toBe("expired");
  });

  it("is used for a redeemed link, even within the validity window (single-use)", () => {
    const used: MagicLink = { ...link, usedAt: "2027-03-06T08:05:00.000Z" };
    expect(magicLinkStatus(used, new Date("2027-03-06T08:06:00.000Z"))).toBe("used");
  });

  it("is unknown when no link matches the token", () => {
    expect(magicLinkStatus(null, new Date())).toBe("unknown");
  });
});

describe("auth TTLs", () => {
  it("magic links live ~15 minutes", () => {
    expect(MAGIC_LINK_TTL_MS).toBe(15 * 60 * 1000);
  });

  it("sessions persist on the device for 30 days", () => {
    expect(SESSION_TTL_MS).toBe(30 * 24 * 60 * 60 * 1000);
  });
});
