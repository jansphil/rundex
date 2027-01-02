// Production Firebase ID-token verifier (spec #67, ADR-0004): verifies the
// JWT signature against Google's securetoken JWKS, plus issuer, audience and
// expiry, and extracts the Runner-relevant claims. Uses jose (WebCrypto —
// runs on Workers; the Node-oriented Firebase Admin SDK is not used).
//
// Injected into the auth module as an IdTokenVerifier — src/index.ts wires
// this in production, tests stub the interface.

import { createRemoteJWKSet, jwtVerify } from "jose";
import type { RunnerAuthClaims } from "@rundex/domain";
import type { IdTokenVerifier } from "./auth";

/** Google's well-known JWKS for Firebase Auth ID tokens (all projects). */
const SECURETOKEN_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

// Shared by every verifier instance and request in this isolate: jose caches
// the fetched keys (honoring the JWKS Cache-Control header), so Google is
// contacted at most once per key rotation, not per request.
const JWKS = createRemoteJWKSet(new URL(SECURETOKEN_JWKS_URL));

/**
 * Builds the production IdTokenVerifier for one Firebase project. The project
 * id fixes the expected issuer (https://securetoken.google.com/<projectId>)
 * and audience (the project id); jwtVerify additionally checks the signature
 * against the JWKS and the exp claim (expired tokens reject).
 */
export function createFirebaseVerifier(projectId: string): IdTokenVerifier {
  if (!projectId) {
    throw new Error("FIREBASE_PROJECT_ID is not configured — cannot verify Firebase ID tokens.");
  }
  const issuer = `https://securetoken.google.com/${projectId}`;
  return {
    async verify(idToken: string): Promise<RunnerAuthClaims | null> {
      try {
        const { payload } = await jwtVerify(idToken, JWKS, { issuer, audience: projectId });
        const email = payload.email;
        if (!payload.sub || typeof email !== "string" || email.length === 0) return null;
        return {
          uid: payload.sub,
          email,
          emailVerified: payload.email_verified === true,
        };
      } catch {
        // Bad signature, wrong issuer/audience, expired, malformed, JWKS/
        // network failure — every verification failure maps to null (the
        // endpoint answers 401). This catch is the single error-handling
        // layer for verifier failures (spec #67 review): the IdTokenVerifier
        // contract is "returns null on failure", callers do not re-catch.
        return null;
      }
    },
  };
}
