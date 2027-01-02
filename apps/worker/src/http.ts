// Shared HTTP-level helpers for the worker handlers: hashing, HTML escaping,
// redirects, and session-cookie construction/parsing. Kept in one module so
// the auth, club, scan and QR-view handlers cannot drift apart.

/** Tokens are stored hashed (SHA-256 hex); the raw token never touches D1. */
export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Escapes a value for safe interpolation into HTML markup/attributes. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** 302 redirect, optionally with a set-cookie header (login flows). */
export function redirect(location: string, setCookie?: string): Response {
  const headers = new Headers({ location });
  if (setCookie) headers.set("set-cookie", setCookie);
  return new Response(null, { status: 302, headers });
}

/**
 * Builds an HttpOnly session cookie. `secure` adds the Secure attribute —
 * set it in production (matching the club cookie), never on localhost dev.
 */
export function sessionCookie(name: string, token: string, maxAgeSeconds: number, secure = false): string {
  return `${name}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure ? "; Secure" : ""}`;
}

/** Expires a session cookie immediately (logout). */
export function clearSessionCookie(name: string, secure = false): string {
  return sessionCookie(name, "", 0, secure);
}

/** Reads one cookie's value from the request's Cookie header, or null. */
export function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

/**
 * 401 for session-scoped endpoints when the rundex_session cookie is missing,
 * expired, or unknown. One shared shape so the handlers cannot drift apart.
 */
export function notAuthenticated(): Response {
  return Response.json({ error: "not_authenticated", message: "Log in first." }, { status: 401 });
}
