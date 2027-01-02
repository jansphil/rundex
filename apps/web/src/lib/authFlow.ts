// Runner sign-in orchestration (ticket #73, spec #67): Firebase Auth
// (Google + email link) signs the Runner in, then the Firebase ID token is
// exchanged once at POST /api/auth/session for the D1-backed HttpOnly cookie
// session — the only session afterwards (ADR-0004). Firebase SDK calls go
// through ./firebase (the mock seam in tests); HTTP goes through ./api.

import { authApi, runnerApi, type Me } from "./api";
import {
  completeEmailSignIn,
  sendEmailSignInLink,
  signInWithGoogle,
  signOutFirebase,
} from "./firebase";

/**
 * Continue URL for Firebase email-link sign-in: back to the SPA root, carrying
 * the pending scan token when one is held, so the Stamp is applied right after
 * sign-in (spec #67 scan carry-through).
 */
export function emailLinkContinueUrl(origin: string, scanToken: string | null): string {
  return scanToken ? `${origin}/?scan=${encodeURIComponent(scanToken)}` : `${origin}/`;
}

/**
 * Exchange a Firebase ID token for the cookie session, then load the profile.
 * Shared tail of every sign-in flow: POST /api/auth/session once, then
 * GET /api/me over the resulting cookie session.
 */
async function exchangeSession(idToken: string): Promise<Me> {
  await authApi.session(idToken);
  return runnerApi.me();
}

/** Google sign-in → exchange the ID token for the cookie session → profile. */
export async function signInWithGoogleAndExchange(): Promise<Me> {
  const idToken = await signInWithGoogle();
  return exchangeSession(idToken);
}

/** Email-link sign-in: Firebase sends the link; the continue URL carries any pending scan. */
export async function sendEmailLink(
  email: string,
  origin: string,
  scanToken: string | null
): Promise<void> {
  await sendEmailSignInLink(email, emailLinkContinueUrl(origin, scanToken));
}

/** Returning from the emailed link: complete Firebase sign-in → exchange → profile. */
export async function completeEmailLinkSignIn(email: string, url: string): Promise<Me> {
  const idToken = await completeEmailSignIn(email, url);
  return exchangeSession(idToken);
}

/**
 * Logout everywhere (ticket #73): Firebase sign-out plus the D1 session
 * logout — both must happen, even when one fails; the first failure propagates.
 */
export async function logoutEverywhere(): Promise<void> {
  const [firebaseResult, apiResult] = await Promise.allSettled([signOutFirebase(), authApi.logout()]);
  if (firebaseResult.status === "rejected") throw firebaseResult.reason;
  if (apiResult.status === "rejected") throw apiResult.reason;
}
