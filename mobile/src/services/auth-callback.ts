import { z } from "zod";
// Shared CoShares hosted-auth callback validation; never parsed by screens.

const successSchema = z.object({ access_token: z.string().min(20), state: z.string().min(32) });
const allowedDev = { scheme: "coshares", hostname: "auth", path: "callback" };
const allowedRelease = { scheme: "https", hostname: "mobile.coshares.com", path: "auth/callback" };

export class AuthCallbackError extends Error {
  constructor(public readonly code: "bad_login" | "cancelled" | "invalid_callback", message: string) { super(message); }
}

export function parseAuthCallback(url: string, expectedState: string) {
  const parsed = new URL(url);
  const target = { scheme: parsed.protocol.replace(":", ""), hostname: parsed.hostname || null, path: parsed.pathname.replace(/^\//, "") };
  const allowed = (target.scheme === allowedDev.scheme && target.hostname === allowedDev.hostname && target.path === allowedDev.path) ||
    (target.scheme === allowedRelease.scheme && target.hostname === allowedRelease.hostname && target.path === allowedRelease.path);
  if (!allowed) throw new AuthCallbackError("invalid_callback", "Untrusted authentication callback");
  const returnedState = parsed.searchParams.get("state") ?? "";
  if (!timingSafeEqual(returnedState, expectedState)) throw new AuthCallbackError("invalid_callback", "Authentication state mismatch");
  const providerError = parsed.searchParams.get("error");
  if (providerError) {
    const code = providerError === "access_denied" ? "cancelled" : "bad_login";
    throw new AuthCallbackError(code, code === "bad_login" ? "The email, password, or verification was not accepted." : "Sign in was cancelled.");
  }
  const values = successSchema.safeParse({ access_token: parsed.searchParams.get("access_token"), state: returnedState });
  if (!values.success) throw new AuthCallbackError("invalid_callback", "The sign-in response was incomplete.");
  return { accessToken: values.data.access_token };
}

export function isAuthAttemptFresh(startedAt: number, now = Date.now(), maxAgeMs = 10 * 60 * 1000) {
  return Number.isFinite(startedAt) && startedAt <= now && now - startedAt <= maxAgeMs;
}
export function isValidMfaCode(code: string) { return /^\d{6}$/.test(code); }

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i += 1) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

