import { describe, expect, it } from "vitest";
import { hashClubPassword, verifyClubPassword } from "../src/index";
// Cross-check with the plain-JS copy used by the local seed script, so the
// seed mechanism and the worker can never drift apart.
// @ts-expect-error plain .mjs module without type declarations
import { hashClubPassword as seedHash, verifyClubPassword as seedVerify } from "../../db/seed/seed-clubs.mjs";

describe("hashClubPassword / verifyClubPassword", () => {
  it("stores the hash in pbkdf2-sha256$iterations$salt$hash format", async () => {
    const hash = await hashClubPassword("correct horse battery staple");
    expect(hash).toMatch(/^pbkdf2-sha256\$\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  });

  it("verifies the correct password", async () => {
    const hash = await hashClubPassword("club-secret");
    await expect(verifyClubPassword("club-secret", hash)).resolves.toBe(true);
  });

  it("rejects a wrong password", async () => {
    const hash = await hashClubPassword("club-secret");
    await expect(verifyClubPassword("club-secret-typo", hash)).resolves.toBe(false);
  });

  it("produces a different salt (and hash) for the same password", async () => {
    const a = await hashClubPassword("club-secret");
    const b = await hashClubPassword("club-secret");
    expect(a).not.toBe(b);
    await expect(verifyClubPassword("club-secret", a)).resolves.toBe(true);
    await expect(verifyClubPassword("club-secret", b)).resolves.toBe(true);
  });

  it("rejects a malformed stored hash", async () => {
    await expect(verifyClubPassword("club-secret", "not-a-hash")).resolves.toBe(false);
    await expect(verifyClubPassword("club-secret", "pbkdf2-sha256$abc$xx$yy")).resolves.toBe(false);
  });

  it("is compatible with the seed script's PBKDF2 implementation", async () => {
    const seedHashValue = await seedHash("seed-password");
    await expect(verifyClubPassword("seed-password", seedHashValue)).resolves.toBe(true);
    const hash = await hashClubPassword("seed-password");
    await expect(seedVerify("seed-password", hash)).resolves.toBe(true);
    await expect(seedVerify("wrong", hash)).resolves.toBe(false);
  });
});
