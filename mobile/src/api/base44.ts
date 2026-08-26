import Constants from "expo-constants";
import { createClient } from "@base44/sdk";
import { loadAccessToken } from "@/auth/session";

export async function createAuthenticatedBase44Client() {
  const extra = Constants.expoConfig?.extra ?? {};
  const token = await loadAccessToken();
  if (!extra.base44AppId || !extra.base44AppBaseUrl) throw new Error("Base44 configuration is missing");
  return createClient({ appId: extra.base44AppId, token: token ?? undefined, appBaseUrl: extra.base44AppBaseUrl, requiresAuth: true });
}
