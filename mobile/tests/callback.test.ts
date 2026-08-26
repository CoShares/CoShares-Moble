import { describe, expect, it } from "vitest";
import { AuthCallbackError, isAuthAttemptFresh, isValidMfaCode, parseAuthCallback } from "../src/auth/callback";

const token = "t".repeat(24);
const state = "a".repeat(64);

describe("auth callback", () => {
  it("accepts the development callback", () => expect(parseAuthCallback(`coshares://auth/callback?access_token=${token}&state=${state}`, state).accessToken).toBe(token));
  it("rejects foreign origins", () => expect(() => parseAuthCallback(`evil://auth/callback?access_token=${token}&state=${state}`, state)).toThrow(AuthCallbackError));
  it("rejects replay or mismatched state", () => expect(() => parseAuthCallback(`coshares://auth/callback?access_token=${token}&state=${state}`, "b".repeat(64))).toThrow("Authentication state mismatch"));
  it("returns a clear bad-login error without echoing provider details", () => expect(() => parseAuthCallback(`coshares://auth/callback?error=invalid_grant&error_description=secret&state=${state}`, state)).toThrow("The email, password, or verification was not accepted."));
  it("rejects expired and future-dated attempts", () => { expect(isAuthAttemptFresh(1_000, 1_000 + 600_001)).toBe(false); expect(isAuthAttemptFresh(2_000, 1_000)).toBe(false); });
  it("accepts only a six-digit MFA code", () => { expect(isValidMfaCode("123456")).toBe(true); expect(isValidMfaCode("12345a")).toBe(false); });
});

