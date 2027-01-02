// Firebase Auth client (ticket #73, spec #67, ADR-0004): Google + email-link
// passwordless sign-in for Runners. The HttpOnly rundex_session cookie is the
// only session — client persistence is "none" (inMemoryPersistence), so a page
// reload forgets the Firebase user and the cookie session carries the login.
// No dual-session sync.
//
// This module is the test seam: every Firebase SDK call goes through the
// helpers below, so tests mock this module instead of the SDK.
//
// The web config holds PLACEHOLDER defaults. apiKey / authDomain / projectId
// are public identifiers (safe to commit), but the real values come from the
// Firebase console (Project settings → Your apps) via Vite env vars — copy
// .env.example to .env and fill them in (see .env.example). The committed
// placeholders keep the build working without a Firebase project; sign-in
// against them fails, which is expected outside a configured environment.
// Also add the app origins to Authorized domains in the Firebase console.

import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  setPersistence,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
} from "firebase/auth";

// Real values come from Vite env vars (copy .env.example to .env and fill in
// the Firebase web config); the placeholder literals are the committed
// defaults so the app builds and loads without a configured Firebase project.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "PAOBU-FILL-IN-apiKey",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "PAOBU-FILL-IN.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "PAOBU-FILL-IN-project-id",
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);

// "None" persistence: no localStorage/IndexedDB auth state on the client.
// Awaited by every sign-in helper so persistence is set before any sign-in.
const persistenceReady = setPersistence(auth, inMemoryPersistence).catch(() => {
  // Persistence setup must never break the module load; sign-in helpers
  // surface any real failure when they run.
});

export const googleProvider = new GoogleAuthProvider();

// The email address is remembered on this device between requesting the link
// and opening it, so the returning user is not asked again (Firebase docs
// pattern). localStorage can be unavailable (private mode) — then the SPA
// prompts for the email on return instead.
const EMAIL_STORAGE_KEY = "rundex_email_for_sign_in";

/** Google sign-in via popup; resolves to the Firebase ID token to exchange. */
export async function signInWithGoogle(): Promise<string> {
  await persistenceReady;
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user.getIdToken();
}

/**
 * Email-link sign-in: Firebase sends the sign-in email. `continueUrl` is where
 * the link returns to (the SPA root, plus ?scan=<token> when a scan is
 * pending). The email is remembered locally for the return trip.
 */
export async function sendEmailSignInLink(email: string, continueUrl: string): Promise<void> {
  await persistenceReady;
  await sendSignInLinkToEmail(auth, email, { url: continueUrl, handleCodeInApp: true });
  try {
    window.localStorage.setItem(EMAIL_STORAGE_KEY, email);
  } catch {
    // localStorage unavailable — the SPA prompts for the email on return.
  }
}

/** Whether the URL is a Firebase email sign-in link returning to the SPA. */
export function isEmailSignInLink(url: string): boolean {
  return isSignInWithEmailLink(auth, url);
}

/** The email remembered when the link was requested on this device, if any. */
export function storedSignInEmail(): string | null {
  try {
    return window.localStorage.getItem(EMAIL_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Completes email-link sign-in on return; resolves to the ID token to exchange. */
export async function completeEmailSignIn(email: string, url: string): Promise<string> {
  await persistenceReady;
  const credential = await signInWithEmailLink(auth, email, url);
  try {
    window.localStorage.removeItem(EMAIL_STORAGE_KEY);
  } catch {
    // ignore — storage unavailable
  }
  return credential.user.getIdToken();
}

/** Firebase sign-out. The D1 session logout is a separate call (authFlow). */
export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

/** Extracts the Firebase error code ("auth/...") from an unknown thrown value. */
export function firebaseErrorCode(err: unknown): string {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return "";
}
