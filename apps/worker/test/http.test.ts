import { describe, expect, it } from "vitest";
import { clearSessionCookie, escapeHtml, getCookie, redirect, sessionCookie, sha256Hex } from "../src/http";

// Unit seam for the shared worker HTTP helpers (apps/worker/src/http.ts) that
// the auth/club/scan/qrView handlers all use. The workers pool runs these in
// workerd like the e2e tests.

describe("shared http helpers", () => {
  it("session cookie is HttpOnly/Lax and carries Secure only when asked (production)", () => {
    expect(sessionCookie("rundex_session", "tok", 100, true)).toBe(
      "rundex_session=tok; HttpOnly; Path=/; SameSite=Lax; Max-Age=100; Secure"
    );
    // Dev (localhost, plain HTTP): no Secure attribute.
    expect(sessionCookie("rundex_session", "tok", 100, false)).toBe(
      "rundex_session=tok; HttpOnly; Path=/; SameSite=Lax; Max-Age=100"
    );
    expect(sessionCookie("rundex_session", "tok", 100)).not.toContain("Secure");
  });

  it("clearSessionCookie expires immediately and keeps Secure in production", () => {
    expect(clearSessionCookie("rundex_session", true)).toBe(
      "rundex_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0; Secure"
    );
    expect(clearSessionCookie("rundex_session", false)).not.toContain("Secure");
  });

  it("getCookie reads one cookie by name from the Cookie header", () => {
    const req = new Request("http://localhost/", {
      headers: { cookie: "other=1; rundex_session=abc123; rundex_club_session=xyz" },
    });
    expect(getCookie(req, "rundex_session")).toBe("abc123");
    expect(getCookie(req, "rundex_club_session")).toBe("xyz");
    expect(getCookie(req, "missing")).toBeNull();
    expect(getCookie(new Request("http://localhost/"), "rundex_session")).toBeNull();
  });

  it("redirect is a 302 with the location header, optionally setting a cookie", () => {
    const bare = redirect("/?auth=used");
    expect(bare.status).toBe(302);
    expect(bare.headers.get("location")).toBe("/?auth=used");
    expect(bare.headers.get("set-cookie")).toBeNull();
    const withCookie = redirect("/", "rundex_session=t; HttpOnly");
    expect(withCookie.headers.get("set-cookie")).toBe("rundex_session=t; HttpOnly");
  });

  it("escapeHtml escapes markup-significant characters", () => {
    expect(escapeHtml(`<a href="x">'&`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
  });

  it("sha256Hex returns the lowercase hex SHA-256 digest", async () => {
    // Known vector: SHA-256 of "abc".
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
