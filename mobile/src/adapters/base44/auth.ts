import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { AuthCallbackError, isAuthAttemptFresh, parseAuthCallback } from "../../services/auth-callback";
import { createBase44Client, base44Configuration } from "./client";
import type { CoSharesUser as AuthenticatedUser } from "../../models";
import { flushActivity, recordActivity } from "../../services/activity";

const TOKEN_KEY = "coshares.base44.accessToken";
const STATE_KEY = "coshares.auth.attempt";
const USER_KEY = "coshares.auth.verifiedUser";
const sessionListeners = new Set<(authenticated: boolean) => void>();
let tokenCache: string | null | undefined;
let tokenRead: Promise<string | null> | undefined;
let verifiedUser: AuthenticatedUser | null | undefined;
let restoreInFlight: Promise<AuthenticatedUser | null> | undefined;
let sessionEpoch = 0;
WebBrowser.maybeCompleteAuthSession();

type StoredAttempt = { state: string; startedAt: number };


async function randomState() {
  const bytes = await Crypto.getRandomBytesAsync(32);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

// Canonical hosted sign-in is https://co-shares.com/login (Base44 form;
// live Sign In button opens it and it retains from_url on arrival).
// /auth/login is a web component that sends members to /app/dashboard and
// strands native sign-in in the browser (Batch 19 regression). Canonicalize
// defensively so a stale EXPO_PUBLIC_*_LOGIN_URL cannot reintroduce it.
export function resolveLoginUrl(loginUrl: string) {
  const url = new URL(loginUrl);
  if (url.pathname === "/auth/login" || url.pathname === "/auth/login/") url.pathname = "/login";
  if (url.hostname === "www.co-shares.com" && url.pathname === "/login") url.hostname = "co-shares.com";
  return url;
}

export async function beginHostedLogin(loginUrl: string) {
  await clearSession();
  const login = resolveLoginUrl(loginUrl);
  const attempt: StoredAttempt = { state: await randomState(), startedAt: Date.now() };
  await SecureStore.setItemAsync(STATE_KEY, JSON.stringify(attempt), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  const callbackUrl = Linking.createURL("auth/callback", { queryParams: { state: attempt.state } });
  const bridgeUrl = new URL("/mobile-auth/callback", login);
  bridgeUrl.searchParams.set("state", attempt.state);
  login.searchParams.set("from_url", bridgeUrl.toString());
  const url = login.toString();
  const result = await WebBrowser.openAuthSessionAsync(url, callbackUrl);
  if (result.type !== "success") {
    await SecureStore.deleteItemAsync(STATE_KEY);
    return { status: result.type as "cancel" | "dismiss" };
  }
  const stored = await SecureStore.getItemAsync(STATE_KEY);
  await SecureStore.deleteItemAsync(STATE_KEY);
  if (!stored) throw new AuthCallbackError("invalid_callback", "Missing authentication state");
  const expected = JSON.parse(stored) as StoredAttempt;
  if (!isAuthAttemptFresh(expected.startedAt)) throw new AuthCallbackError("invalid_callback", "The sign-in attempt expired. Please start again.");
  const { accessToken } = parseAuthCallback(result.url, expected.state);
  const user = await verifyIdentity(accessToken);
  await SecureStore.setItemAsync(TOKEN_KEY, accessToken, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  tokenCache = accessToken;
  verifiedUser = user;
  sessionListeners.forEach(listener => listener(true));
  recordActivity({ action: "signed_in", environmentType: "account" });
  void flushActivity();
  return { status: "success" as const, user };
}

async function verifyIdentity(token: string): Promise<AuthenticatedUser> {
  const client = await createBase44Client(token);
  try {
    const user = await client.auth.me();
    if (!user || user.app_id !== base44Configuration().appId) throw new Error("This account does not belong to the configured CoShares application");
    return { id: user.id, email: user.email, role: user.role };
  } finally { client.cleanup(); }
}

function isRejectedSession(error: unknown) {
  const value = error as {status?: number; code?: string; response?: {status?: number; data?: {code?: string; error?: {code?: string}}}} | null;
  const status = value?.status ?? value?.response?.status;
  const code = value?.code ?? value?.response?.data?.code ?? value?.response?.data?.error?.code;
  return status === 401 || code === "UNAUTHORIZED" || code === "AUTHENTICATION_REQUIRED";
}

async function storedUser() {
  if (verifiedUser !== undefined) return verifiedUser;
  const raw = await SecureStore.getItemAsync(USER_KEY);
  if (!raw) return (verifiedUser = null);
  try { return (verifiedUser = JSON.parse(raw) as AuthenticatedUser); } catch { return (verifiedUser = null); }
}

export function restoreSession() {
  if (restoreInFlight) return restoreInFlight;
  const epoch = sessionEpoch;
  restoreInFlight = (async () => {
    const token = await loadAccessToken();
    if (!token) return null;
    const previouslyVerified = await storedUser();
    if (previouslyVerified) return previouslyVerified;
    try {
      const user = await verifyIdentity(token);
      if (epoch !== sessionEpoch) return null;
      verifiedUser = user;
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
      return user;
    } catch (error) {
      if (isRejectedSession(error)) { await clearSession(); return null; }
      // A network interruption must not destroy a valid login. The last
      // verified identity unlocks cached screens while reads retry normally.
      throw error;
    }
  })().finally(() => { restoreInFlight = undefined; });
  return restoreInFlight;
}

export function loadAccessToken() {
  if (tokenCache !== undefined) return Promise.resolve(tokenCache);
  if (!tokenRead) tokenRead = SecureStore.getItemAsync(TOKEN_KEY).then(value => (tokenCache = value)).finally(() => { tokenRead = undefined; });
  return tokenRead;
}
export function subscribeToSession(listener: (authenticated: boolean) => void) {
  sessionListeners.add(listener);
  return () => { sessionListeners.delete(listener); };
}
export async function clearSession() {
  if (tokenCache) { recordActivity({ action: "signed_out", environmentType: "account" }); await Promise.race([flushActivity().catch(() => undefined), new Promise(done => setTimeout(done, 1200))]); }
  sessionEpoch += 1;
  tokenCache = null;
  verifiedUser = null;
  await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(STATE_KEY), SecureStore.deleteItemAsync(USER_KEY)]);
  sessionListeners.forEach(listener => listener(false));
}

