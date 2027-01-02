import { beforeEach, describe, expect, it, vi } from "vitest";

// Auth-flow tests (ticket #73, spec #67): the SPA signs in with Firebase,
// exchanges the ID token once at POST /api/auth/session, and loads the
// profile over the resulting cookie session. Firebase SDK calls are mocked
// at the src/lib/firebase module boundary — the seam — and the API client at
// src/lib/api, so no Firebase emulator or network is needed (spec #67
// story 19).

vi.mock("../src/lib/firebase", () => ({
  signInWithGoogle: vi.fn(),
  sendEmailSignInLink: vi.fn(),
  completeEmailSignIn: vi.fn(),
  signOutFirebase: vi.fn(),
}));

vi.mock("../src/lib/api", () => ({
  authApi: { session: vi.fn(), logout: vi.fn() },
  runnerApi: { me: vi.fn() },
}));

import {
  completeEmailSignIn,
  sendEmailSignInLink,
  signInWithGoogle,
  signOutFirebase,
} from "../src/lib/firebase";
import { authApi, runnerApi, type Me } from "../src/lib/api";
import {
  completeEmailLinkSignIn,
  emailLinkContinueUrl,
  logoutEverywhere,
  sendEmailLink,
  signInWithGoogleAndExchange,
} from "../src/lib/authFlow";

const mockSignInWithGoogle = vi.mocked(signInWithGoogle);
const mockSendEmailSignInLink = vi.mocked(sendEmailSignInLink);
const mockCompleteEmailSignIn = vi.mocked(completeEmailSignIn);
const mockSignOutFirebase = vi.mocked(signOutFirebase);
const mockSession = vi.mocked(authApi.session);
const mockApiLogout = vi.mocked(authApi.logout);
const mockMe = vi.mocked(runnerApi.me);

const profile: Me = {
  email: "runner@example.com",
  displayName: null,
  edition: null,
  checklist: [],
  completed: false,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("emailLinkContinueUrl", () => {
  it("returns the SPA root when no scan is pending", () => {
    expect(emailLinkContinueUrl("https://rundex.example", null)).toBe("https://rundex.example/");
  });

  it("carries the pending scan token so the stamp survives the email round-trip", () => {
    expect(emailLinkContinueUrl("https://rundex.example", "abc123")).toBe(
      "https://rundex.example/?scan=abc123"
    );
  });

  it("encodes the scan token", () => {
    expect(emailLinkContinueUrl("https://rundex.example", "a b&c")).toBe(
      "https://rundex.example/?scan=a%20b%26c"
    );
  });
});

describe("signInWithGoogleAndExchange", () => {
  it("posts the Firebase ID token to the session endpoint, then loads the profile", async () => {
    mockSignInWithGoogle.mockResolvedValue("id-token-123");
    mockSession.mockResolvedValue({ status: "ok" });
    mockMe.mockResolvedValue(profile);

    const result = await signInWithGoogleAndExchange();

    expect(mockSession).toHaveBeenCalledWith("id-token-123");
    expect(result).toEqual(profile);
    // The profile is loaded only after the session cookie is set.
    expect(mockSession.mock.invocationCallOrder[0]).toBeLessThan(mockMe.mock.invocationCallOrder[0]);
  });

  it("propagates a rejected session exchange without loading the profile", async () => {
    mockSignInWithGoogle.mockResolvedValue("id-token-123");
    mockSession.mockRejectedValue(new Error("invalid_token"));

    await expect(signInWithGoogleAndExchange()).rejects.toThrow("invalid_token");
    expect(mockMe).not.toHaveBeenCalled();
  });
});

describe("sendEmailLink", () => {
  it("sends the link with a continue URL carrying the pending scan token", async () => {
    mockSendEmailSignInLink.mockResolvedValue(undefined);

    await sendEmailLink("runner@example.com", "https://rundex.example", "abc123");

    expect(mockSendEmailSignInLink).toHaveBeenCalledWith(
      "runner@example.com",
      "https://rundex.example/?scan=abc123"
    );
  });

  it("sends the link with the plain SPA root when no scan is pending", async () => {
    mockSendEmailSignInLink.mockResolvedValue(undefined);

    await sendEmailLink("runner@example.com", "https://rundex.example", null);

    expect(mockSendEmailSignInLink).toHaveBeenCalledWith("runner@example.com", "https://rundex.example/");
  });
});

describe("completeEmailLinkSignIn", () => {
  it("completes Firebase sign-in, exchanges the ID token, and loads the profile", async () => {
    mockCompleteEmailSignIn.mockResolvedValue("id-token-xyz");
    mockSession.mockResolvedValue({ status: "ok" });
    mockMe.mockResolvedValue(profile);

    const result = await completeEmailLinkSignIn("runner@example.com", "https://rundex.example/?oobCode=code");

    expect(mockCompleteEmailSignIn).toHaveBeenCalledWith("runner@example.com", "https://rundex.example/?oobCode=code");
    expect(mockSession).toHaveBeenCalledWith("id-token-xyz");
    expect(result).toEqual(profile);
  });

  it("propagates Firebase errors without calling the session endpoint", async () => {
    mockCompleteEmailSignIn.mockRejectedValue(Object.assign(new Error("expired"), { code: "auth/expired-action-code" }));

    await expect(
      completeEmailLinkSignIn("runner@example.com", "https://rundex.example/?oobCode=code")
    ).rejects.toThrow("expired");
    expect(mockSession).not.toHaveBeenCalled();
    expect(mockMe).not.toHaveBeenCalled();
  });
});

describe("logoutEverywhere", () => {
  it("signs out of Firebase and the D1 session — both must happen", async () => {
    mockSignOutFirebase.mockResolvedValue(undefined);
    mockApiLogout.mockResolvedValue({ status: "ok" });

    await logoutEverywhere();

    expect(mockSignOutFirebase).toHaveBeenCalled();
    expect(mockApiLogout).toHaveBeenCalled();
  });

  it("still calls the D1 logout when Firebase sign-out fails, and propagates the error", async () => {
    mockSignOutFirebase.mockRejectedValue(new Error("firebase down"));
    mockApiLogout.mockResolvedValue({ status: "ok" });

    await expect(logoutEverywhere()).rejects.toThrow("firebase down");
    expect(mockApiLogout).toHaveBeenCalled();
  });
});
