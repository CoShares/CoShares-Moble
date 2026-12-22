import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

import {
  parseNudgeBadge,
  parseNudgeInbox,
  parseNudgePreferences,
  preferencesMatch,
  routeForNudge,
  routeFromPushData,
  tapStampActions,
  totalBadgeCount,
  type NudgePreferences,
} from "../src/notifications/nudge";
import { createNudgeApi } from "../src/notifications/nudge-api";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

const fallback: NudgePreferences = {
  inboxEnabled: true,
  pushEnabled: true,
  emailEnabled: false,
  quietHoursEnabled: true,
  quietStartHour: 22,
  quietEndHour: 7,
  timezone: "America/New_York",
  weeklyLimit: 3,
  mutedRuleKeys: [],
};

describe("Batch 11 nudge contract parsing", () => {
  it("parses inbox rows defensively and drops id-less rows", () => {
    const items = parseNudgeInbox({
      items: [
        {
          nudge_id: "n1",
          audience: "mentor",
          rule_key: "circle_inactive",
          severity: "action",
          title: "Check in",
          body: "Two members drifted",
          status: "sent",
          environment: { type: "circle", id: "c1", name: "HAvOK" },
          sent_at: "2026-12-21T12:00:00Z",
          destination: "circle_feed",
          is_financial: false,
        },
        { title: "no id" },
        null,
        "junk",
      ],
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      nudgeId: "n1",
      audience: "mentor",
      environmentName: "HAvOK",
      isFinancial: false,
    });
  });

  it("badge counts never go negative or NaN", () => {
    expect(parseNudgeBadge({ unread: 2, mentor_unread: 1 })).toEqual({
      unread: 2,
      mentorUnread: 1,
    });
    expect(totalBadgeCount({ unread: 2, mentorUnread: 1 })).toBe(3);
    expect(parseNudgeBadge({ unread: "x", mentor_unread: -4 })).toEqual({
      unread: 0,
      mentorUnread: 0,
    });
    expect(parseNudgeBadge(null)).toEqual({ unread: 0, mentorUnread: 0 });
  });

  it("preferences parse with fallback and read-back match is strict", () => {
    const parsed = parseNudgePreferences(
      {
        preferences: {
          push_enabled: false,
          quiet_hours: { enabled: true, start_hour: 21, end_hour: 8 },
          weekly_limit: 5,
          muted_rule_keys: ["circle_feed"],
        },
      },
      fallback,
    );
    expect(parsed.pushEnabled).toBe(false);
    expect(parsed.quietStartHour).toBe(21);
    expect(parsed.weeklyLimit).toBe(5);
    expect(preferencesMatch(parsed, parsed)).toBe(true);
    expect(preferencesMatch(parsed, { ...parsed, weeklyLimit: 3 })).toBe(false);
  });
});

describe("Batch 11 routing and tap semantics", () => {
  it("tap stamps acted + seen and never resolves", () => {
    expect(tapStampActions()).toEqual(["acted", "seen"]);
    const apiSource = read("src/notifications/nudge-api.ts");
    expect(apiSource).not.toMatch(/action:\s*"resolve"/);
    expect(read("app/nudges/[nudgeId].tsx")).not.toMatch(/stamp\("resolve"/);
  });

  it("routes destinations to real screens, unknown to inbox", () => {
    expect(
      routeForNudge({
        destination: "circle_tasks",
        environmentType: "circle",
        environmentId: "c1",
      }),
    ).toBe("/environment/circle/c1/community/tasks");
    expect(routeForNudge({ ruleKey: "brokerage_disconnected" })).toBe(
      "/solo/accounts",
    );
    expect(routeForNudge({ ruleKey: "payment_failed" })).toBe("/billing");
    expect(routeForNudge({ destination: "https://evil.example" })).toBe(
      "/nudges",
    );
    expect(routeForNudge({ destination: "/environment/club/x1" })).toBe(
      "/environment/club/x1",
    );
  });

  it("push data routes through the ledger handler by nudge id", () => {
    expect(routeFromPushData({ nudge_id: "abc", destination: "x" })).toBe(
      "/nudges/abc",
    );
    expect(routeFromPushData({ route: "//evil.example" })).toBe("/nudges");
    expect(routeFromPushData(null)).toBe("/nudges");
  });
});

describe("Batch 11 nudge API (mocked invoke, zero live calls)", () => {
  it("sends contract-shaped bodies for every action", async () => {
    const invoke = vi.fn(async (_name: string, body: Record<string, unknown>) => {
      if (body.action === "inbox") return { items: [] };
      if (body.action === "badge") return { unread: 1, mentor_unread: 0 };
      if (body.action === "preferences")
        return {
          preferences: {
            inbox_enabled: true,
            push_enabled: true,
            email_enabled: false,
            quiet_hours: { enabled: true, start_hour: 22, end_hour: 7 },
            timezone: "America/New_York",
            weekly_limit: 3,
            muted_rule_keys: [],
          },
        };
      return { ok: true };
    });
    const api = createNudgeApi(invoke);
    await api.inbox({ limit: 50 });
    await api.badge();
    await api.stamp("acted", "n1");
    await api.stamp("seen", "n1");
    await api.registerDevice({
      expoPushToken: "ExponentPushToken[test]",
      platform: "ios",
      deviceId: "device-1",
      appVersion: "0.1.0",
      permissionStatus: "granted",
    });
    await api.unregisterDevice("device-1", "ExponentPushToken[test]");
    const bodies = invoke.mock.calls.map((call) => call[1]);
    expect(invoke.mock.calls.every((call) => call[0] === "nudgeInbox")).toBe(true);
    expect(bodies).toContainEqual({ action: "inbox", limit: 50 });
    expect(bodies).toContainEqual({ action: "acted", nudge_id: "n1" });
    expect(bodies).toContainEqual({
      action: "device_register",
      expo_push_token: "ExponentPushToken[test]",
      platform: "ios",
      device_id: "device-1",
      app_version: "0.1.0",
      permission_status: "granted",
    });
    expect(bodies.some((body) => body.action === "resolve")).toBe(false);
    // Identity never rides in the body.
    expect(JSON.stringify(bodies)).not.toMatch(/member_id|user_id/);
  });

  it("preference save proves itself by read-back", async () => {
    let stored: Record<string, unknown> | undefined;
    const invoke = vi.fn(async (_name: string, body: Record<string, unknown>) => {
      if (body.action === "preferences_set") {
        stored = body;
        return { ok: true };
      }
      return { preferences: stored };
    });
    const api = createNudgeApi(invoke);
    const result = await api.savePreferences(fallback, fallback);
    expect(result.saved).toBe(true);
  });

  it("dead notification service URL is gone from the app", () => {
    for (const path of [
      "src/notifications/service.ts",
      "app/notifications.tsx",
      "src/notifications/NotificationProvider.tsx",
    ]) {
      expect(read(path)).not.toContain("notificationsServiceUrl");
      expect(read(path)).not.toContain("/v1/devices");
    }
    expect(read("src/notifications/service.ts")).toContain("device_register".length ? "registerDevice" : "");
  });
});
