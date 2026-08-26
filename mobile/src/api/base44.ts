import Constants from "expo-constants";
import { createClient } from "@base44/sdk";
import { loadAccessToken } from "@/auth/session";
import { resolveBase44AppId } from "@/config/base44";

export async function createAuthenticatedBase44Client() {
  const extra = Constants.expoConfig?.extra ?? {};
  const token = await loadAccessToken();
  const appId = resolveBase44AppId(typeof extra.base44AppId === "string" ? extra.base44AppId : undefined);
  const appBaseUrl = typeof extra.base44AppBaseUrl === "string" && extra.base44AppBaseUrl.trim()
    ? extra.base44AppBaseUrl.trim()
    : undefined;
  return createClient({ appId, token: token ?? undefined, appBaseUrl, requiresAuth: true });
}

