import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import * as Crypto from "expo-crypto";
import { createClient } from "@base44/sdk";
import { AuthCallbackError, isAuthAttemptFresh, isValidMfaCode, parseAuthCallback } from "./callback";
import { resolveBase44AppId } from "@/config/base44";

const TOKEN_KEY = "coshares.base44.accessToken";
const PENDING_TOKEN_KEY = "coshares.base44.pendingAccessToken";
const STATE_KEY = "coshares.auth.attempt";
WebBrowser.maybeCompleteAuthSession();

export type AuthenticatedUser = { id: string; email: string; role: string; appId: string };
type StoredAttempt = { state: string; startedAt: number };

function configuredAppId() {
  const value = Constants.expoConfig?.extra?.base44AppId;
  return resolveBase44AppId(typeof value === "string" ? value : undefined);
}

function clientFor(token: string) {
  const extra = Constants.expoConfig?.extra ?? {};
  const appBaseUrl = typeof extra.base44AppBaseUrl === "string" && extra.base44AppBaseUrl.trim() ? extra.base44AppBaseUrl.trim() : undefined;
  return createClient({ appId: configuredAppId(), token, appBaseUrl, requiresAuth: true });
}

async function verifyIdentity(token: string): Promise<AuthenticatedUser> {
  const client = clientFor(token);
  try {
    const user = await client.auth.me();
    if (!user || user.app_id !== configuredAppId()) throw new Error("Authenticated user belongs to a different Base44 application");
    return { id: user.id, email: user.email, role: user.role, appId: user.app_id };
  } finally { client.cleanup(); }
}

async function randomState() {
  const bytes = await Crypto.getRandomBytesAsync(32);
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

export async function beginHostedLogin(loginUrl: string) {
  await clearSession();
  const attempt: StoredAttempt = { state: await randomState(), startedAt: Date.now() };
  const redirectUri = Linking.createURL("auth/callback");
  await SecureStore.setItemAsync(STATE_KEY, JSON.stringify(attempt));
  const url = `${loginUrl}${loginUrl.includes("?") ? "&" : "?"}from_url=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(attempt.state)}`;
  const result = await WebBrowser.openAuthSessionAsync(url, redirectUri);
  if (result.type !== "success") { await clearPendingAuthentication(); return { status: result.type as "cancel" | "dismiss" }; }
  const stored = await SecureStore.getItemAsync(STATE_KEY);
  await SecureStore.deleteItemAsync(STATE_KEY);
  if (!stored) throw new AuthCallbackError("invalid_callback", "Missing authentication state");
  const expected = JSON.parse(stored) as StoredAttempt;
  if (!isAuthAttemptFresh(expected.startedAt)) throw new AuthCallbackError("invalid_callback", "The sign-in attempt expired. Please start again.");
  const { accessToken } = parseAuthCallback(result.url, expected.state);
  const user = await verifyIdentity(accessToken);
  await SecureStore.setItemAsync(PENDING_TOKEN_KEY, accessToken, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  return { status: "mfa_required" as const, user };
}

async function invokeMfa(name: "sendMfaCode" | "verifyMfaCode", body: Record<string, unknown>) {
  const token = await SecureStore.getItemAsync(PENDING_TOKEN_KEY);
  if (!token) throw new Error("Sign in expired. Please start again.");
  const client = clientFor(token);
  try { const response = await client.functions.invoke(name, body); return response?.data ?? response; }
  finally { client.cleanup(); }
}

export const sendMfaCode = () => invokeMfa("sendMfaCode", { context: "mobile_login" });
export async function completeMfa(code: string) {
  if (!isValidMfaCode(code)) throw new Error("Enter the six-digit code from your email.");
  const result = await invokeMfa("verifyMfaCode", { code });
  if (!result?.success) throw new Error(result?.error || "That verification code was not accepted.");
  const pendingToken = await SecureStore.getItemAsync(PENDING_TOKEN_KEY);
  if (!pendingToken) throw new Error("Sign in expired. Please start again.");
  const user = await verifyIdentity(pendingToken);
  await SecureStore.setItemAsync(TOKEN_KEY, pendingToken, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  await clearPendingAuthentication();
  return user;
}

export async function restoreSession() {
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  if (!token) return null;
  try { return await verifyIdentity(token); } catch { await clearSession(); return null; }
}

export const loadAccessToken = () => SecureStore.getItemAsync(TOKEN_KEY);
export async function clearPendingAuthentication() { await Promise.all([SecureStore.deleteItemAsync(PENDING_TOKEN_KEY), SecureStore.deleteItemAsync(STATE_KEY)]); }
export async function clearSession() { await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(PENDING_TOKEN_KEY), SecureStore.deleteItemAsync(STATE_KEY)]); }

