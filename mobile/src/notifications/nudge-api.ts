// Authenticated client for POST /functions/nudgeInbox (member session).
// Identity comes from the session, never from the body. Every call is
// injectable so tests mock the invoke — zero live Base44 calls in tests.
import {
  parseNudgeBadge,
  parseNudgeInbox,
  parseNudgePreferences,
  preferencesMatch,
  preferencesPayload,
  type NudgeBadge,
  type NudgeItem,
  type NudgePreferences,
} from "./nudge";

export type NudgeInvoke = (
  name: string,
  body: Record<string, unknown>,
) => Promise<unknown>;

async function defaultInvoke(
  name: string,
  body: Record<string, unknown>,
): Promise<unknown> {
  const { invokeBase44Function } = await import(
    "../adapters/base44/transport"
  );
  return invokeBase44Function(name, body);
}

export type NudgeApi = {
  inbox: (options?: {
    limit?: number;
    status?: string;
    audience?: "member" | "mentor";
  }) => Promise<NudgeItem[]>;
  badge: () => Promise<NudgeBadge>;
  stamp: (
    action: "seen" | "acted" | "dismiss",
    nudgeId: string,
  ) => Promise<void>;
  preferences: (fallback: NudgePreferences) => Promise<NudgePreferences>;
  savePreferences: (
    next: NudgePreferences,
    fallback: NudgePreferences,
  ) => Promise<{ saved: boolean; preferences: NudgePreferences }>;
  registerDevice: (device: {
    expoPushToken: string;
    platform: "ios" | "android";
    deviceId: string;
    appVersion?: string;
    permissionStatus: string;
  }) => Promise<void>;
  unregisterDevice: (deviceId: string, expoPushToken?: string) => Promise<void>;
};

export function createNudgeApi(invoke: NudgeInvoke = defaultInvoke): NudgeApi {
  const call = (body: Record<string, unknown>) => invoke("nudgeInbox", body);
  return {
    async inbox(options = {}) {
      const payload = await call({
        action: "inbox",
        limit: options.limit ?? 50,
        ...(options.status ? { status: options.status } : {}),
        ...(options.audience ? { audience: options.audience } : {}),
      });
      return parseNudgeInbox(payload);
    },
    async badge() {
      return parseNudgeBadge(await call({ action: "badge" }));
    },
    async stamp(action, nudgeId) {
      // Deliberately no "resolve" here: tapping or dismissing in the app
      // never closes the issue. The sweep resolves on the fixing action.
      await call({ action, nudge_id: nudgeId });
    },
    async preferences(fallback) {
      return parseNudgePreferences(
        await call({ action: "preferences" }),
        fallback,
      );
    },
    async savePreferences(next, fallback) {
      await call({ action: "preferences_set", ...preferencesPayload(next) });
      // Read back from the ledger; success only when it matches.
      const readBack = parseNudgePreferences(
        await call({ action: "preferences" }),
        fallback,
      );
      return { saved: preferencesMatch(next, readBack), preferences: readBack };
    },
    async registerDevice(device) {
      await call({
        action: "device_register",
        expo_push_token: device.expoPushToken,
        platform: device.platform,
        device_id: device.deviceId,
        ...(device.appVersion ? { app_version: device.appVersion } : {}),
        permission_status: device.permissionStatus,
      });
    },
    async unregisterDevice(deviceId, expoPushToken) {
      await call({
        action: "device_unregister",
        device_id: deviceId,
        ...(expoPushToken ? { expo_push_token: expoPushToken } : {}),
      });
    },
  };
}

export const nudgeApi = createNudgeApi();
