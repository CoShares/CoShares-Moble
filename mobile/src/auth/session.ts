import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import * as Crypto from "expo-crypto";
import { parseAuthCallback } from "./callback";

const TOKEN_KEY = "coshares.base44.accessToken";
const STATE_KEY = "coshares.auth.state";
WebBrowser.maybeCompleteAuthSession();

async function randomState() {
  const bytes = await Crypto.getRandomBytesAsync(32);
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

export async function beginHostedLogin(loginUrl: string) {
  const state = await randomState();
  const redirectUri = Linking.createURL("auth/callback");
  await SecureStore.setItemAsync(STATE_KEY, state);
  const url = `${loginUrl}${loginUrl.includes("?") ? "&" : "?"}from_url=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(state)}`;
  const result = await WebBrowser.openAuthSessionAsync(url, redirectUri);
  if (result.type !== "success") return { status: result.type as "cancel" | "dismiss" };
  const expected = await SecureStore.getItemAsync(STATE_KEY);
  await SecureStore.deleteItemAsync(STATE_KEY);
  if (!expected) throw new Error("Missing authentication state");
  const { accessToken } = parseAuthCallback(result.url, expected);
  await SecureStore.setItemAsync(TOKEN_KEY, accessToken, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  return { status: "success" as const };
}

export const loadAccessToken = () => SecureStore.getItemAsync(TOKEN_KEY);
export async function clearSession() { await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(STATE_KEY)]); }
