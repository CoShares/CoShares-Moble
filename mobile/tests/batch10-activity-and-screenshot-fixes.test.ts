import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  ACTIVITY_ACTIONS,
  ACTIVITY_MAX_BATCH,
  activitySessionId,
  activitySourcePlatform,
  buildActivityEvent,
  createActivityRecorder,
  sanitizeActivityDetails,
  type ActivityEvent,
} from "../src/services/activity";
import {
  feedBadgeCount,
  meetingBadgeCount,
  taskBadgeCount,
} from "../src/features/feed/badge-counts";
import { filterNetworkMembers } from "../src/features/dashboard/network";
import { NetworkMemberSchema } from "../contracts/v1";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const memoryStorage = () => {
  let value: string | null = null;
  return {
    get: async () => value,
    set: async (next: string) => {
      value = next;
    },
    peek: () => value,
  };
};

describe("Batch 10 activity ledger service", () => {
  it("batches at most 50 events per call", async () => {
    const batches: ActivityEvent[][] = [];
    const recorder = createActivityRecorder({
      storage: null,
      flushSize: 10_000,
      sender: async (payload) => {
        batches.push(payload.events);
      },
    });
    for (let index = 0; index < 120; index += 1) {
      recorder.record({ action: "post_created", environmentType: "circle" });
    }
    await recorder.flush();
    expect(batches.map((batch) => batch.length)).toEqual([50, 50, 20]);
    expect(ACTIVITY_MAX_BATCH).toBe(50);
    expect(recorder.pendingCount()).toBe(0);
  });

  it("keeps dedupe_key stable across a failed send and retry", async () => {
    const sent: string[][] = [];
    let fail = true;
    const recorder = createActivityRecorder({
      storage: memoryStorage(),
      flushSize: 10_000,
      sender: async (payload) => {
        sent.push(payload.events.map((event) => event.dedupe_key));
        if (fail) throw new Error("offline");
      },
    });
    recorder.record({ action: "comment_created", environmentType: "circle" });
    recorder.record({ action: "reaction_added", environmentType: "circle" });
    await recorder.flush();
    expect(recorder.pendingCount()).toBe(2);
    fail = false;
    await recorder.flush();
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
    expect(recorder.pendingCount()).toBe(0);
  });

  it("restores the persisted queue with original dedupe keys", async () => {
    const storage = memoryStorage();
    const first = createActivityRecorder({
      storage,
      flushSize: 10_000,
      sender: async () => {
        throw new Error("offline");
      },
    });
    first.record({ action: "task_completed", environmentType: "circle" });
    await first.flush();
    // Let the fire-and-forget persist land.
    await new Promise((done) => setTimeout(done, 10));
    expect(storage.peek()).toContain("task_completed");

    const keys: string[] = [];
    const second = createActivityRecorder({
      storage,
      flushSize: 10_000,
      sender: async (payload) => {
        keys.push(...payload.events.map((event) => event.dedupe_key));
      },
    });
    await second.flush();
    const persisted = JSON.parse(storage.peek() ?? "[]") as ActivityEvent[];
    expect(keys).toHaveLength(1);
    expect(persisted).toEqual([]);
  });

  it("is fire-and-forget: sender failure never throws into the caller", async () => {
    const recorder = createActivityRecorder({
      storage: null,
      flushSize: 1,
      sender: async () => {
        throw new Error("server down");
      },
    });
    expect(() =>
      recorder.record({ action: "signed_in", environmentType: "account" }),
    ).not.toThrow();
    await expect(recorder.flush()).resolves.toBeUndefined();
    expect(recorder.pendingCount()).toBe(1);
  });

  it("never puts identity, amounts, or content in the payload", () => {
    const event = buildActivityEvent({
      action: "report_opened",
      environmentType: "circle",
      environmentId: "circle-1",
      referenceType: "report",
      referenceId: "circle_performance",
      details: {
        channel: "everyone",
        amount: 500,
        balance: 10_000,
        member_id: "someone",
        email: "a@example.com",
        body: "post text that must not travel",
        title: "A very long piece of content ".repeat(10),
      } as never,
    });
    const serialized = JSON.stringify(event);
    for (const forbidden of [
      "member_id",
      "member_name",
      "amount",
      "balance",
      "a@example.com",
      "post text",
    ]) {
      expect(serialized).not.toContain(forbidden);
    }
    expect(event.details).toEqual({ channel: "everyone" });
    expect(sanitizeActivityDetails({ gain_loss: 3, area: "home" })).toEqual({
      area: "home",
    });
  });

  it("registry has no money-confirmation action a device could send", () => {
    for (const action of ACTIVITY_ACTIONS) {
      expect(action).not.toMatch(/payment|contribution_completed|checkout_completed|_confirmed|_paid/);
    }
    expect(ACTIVITY_ACTIONS).toContain("contribution_started");
    expect(ACTIVITY_ACTIONS).toContain("checkout_started");
  });

  it("maps source_platform and keeps one stable session id", () => {
    expect(activitySourcePlatform("ios")).toBe("ios");
    expect(activitySourcePlatform("android")).toBe("android");
    expect(activitySessionId()).toBe(activitySessionId());
    const a = buildActivityEvent({ action: "circle_viewed" });
    const b = buildActivityEvent({ action: "club_viewed" });
    expect(a.session_id).toBe(b.session_id);
    expect(a.dedupe_key).not.toBe(b.dedupe_key);
  });

  it("throttles repeat views per environment inside the window", async () => {
    let now = 1_000_000;
    const recorder = createActivityRecorder({
      storage: null,
      flushSize: 10_000,
      now: () => now,
      sender: async () => undefined,
    });
    recorder.recordView({
      action: "circle_viewed",
      environmentType: "circle",
      environmentId: "c1",
    });
    recorder.recordView({
      action: "circle_viewed",
      environmentType: "circle",
      environmentId: "c1",
    });
    recorder.recordView({
      action: "circle_viewed",
      environmentType: "circle",
      environmentId: "c2",
    });
    expect(recorder.pendingCount()).toBe(2);
    now += 6 * 60_000;
    recorder.recordView({
      action: "circle_viewed",
      environmentType: "circle",
      environmentId: "c1",
    });
    expect(recorder.pendingCount()).toBe(3);
  });

  it("screens call the service, never the function directly", () => {
    const service = read("src/services/activity.ts");
    expect(service).toContain('"activityRecord"');
    for (const path of [
      "src/components/circle/CircleShell.tsx",
      "app/(tabs)/index.tsx",
      "app/(tabs)/social.tsx",
    ]) {
      expect(read(path)).not.toContain("activityRecord");
    }
  });
});

describe("Batch 10 badge consistency", () => {
  const post = (
    user_id: string,
    created_date: string,
    comments: never[] = [],
  ) => ({ user_id, created_date, comments });

  it("feed badge is zero when nothing is new, whatever the server said", () => {
    const seen = Date.parse("2026-12-21T12:00:00Z");
    expect(
      feedBadgeCount({
        channels: {
          everyone: [post("other", "2026-12-21T11:00:00Z")],
        },
        watermarks: { everyone: seen },
        userId: "me",
      }),
    ).toBe(0);
  });

  it("feed badge counts unread posts, comments on mine, replies to mine", () => {
    const seen = Date.parse("2026-12-21T12:00:00Z");
    const count = feedBadgeCount({
      channels: {
        everyone: [
          post("other", "2026-12-21T13:00:00Z"),
          post("me", "2026-12-21T10:00:00Z", [
            {
              user_id: "other",
              created_date: "2026-12-21T13:30:00Z",
              replies: [],
            },
          ] as never[]),
          post("other", "2026-12-21T10:00:00Z", [
            {
              user_id: "me",
              created_date: "2026-12-21T10:30:00Z",
              replies: [
                { user_id: "other", created_date: "2026-12-21T14:00:00Z" },
              ],
            },
          ] as never[]),
          post("me", "2026-12-21T15:00:00Z"),
        ],
      },
      watermarks: { everyone: seen },
      userId: "me",
    });
    expect(count).toBe(3);
  });

  it("tasks badge counts only incomplete tasks assigned to me", () => {
    expect(
      taskBadgeCount([
        // The one task Derrick created, assigned to others: no badge.
        { created_by_user_id: "me", status: "open", my_assignment: null },
        {
          created_by_user_id: "other",
          my_assignment: { status: "completed", completed_at: "2026-12-20" },
        },
        { created_by_user_id: "other", my_assignment: { status: "open" } },
        { created_by_user_id: "me", my_status: "in_progress" },
      ]),
    ).toBe(2);
  });

  it("meetings badge ignores past meetings", () => {
    const now = Date.parse("2026-12-21T12:00:00Z");
    expect(
      meetingBadgeCount(
        [
          { meeting_at: "2026-12-20T12:00:00Z", unread: true },
          { meeting_at: "2026-12-22T12:00:00Z", unread: true },
          { meeting_at: "2026-12-22T12:00:00Z", unread: false },
        ],
        now,
      ),
    ).toBe(1);
  });

  it("Circle home derives badges instead of raw server counts", () => {
    const workspace = read("src/components/circle/CircleWorkspace.tsx");
    expect(workspace).toContain("feedBadgeCount");
    expect(workspace).toContain("taskBadgeCount");
    expect(workspace).not.toContain("badge={feed.data?.unread_total}");
    expect(workspace).not.toContain("badge={tasks.data?.unread}");
  });
});

describe("Batch 10 screenshot fixes", () => {
  it("closed positions header clears the status bar on every open", () => {
    const modal = read("src/components/circle/ClosedPositionsModal.tsx");
    expect(modal).toContain("useSafeAreaInsets");
    expect(modal).toContain("Math.max(insets.top,54)");
  });

  it("Profile & Settings native modules are optional, never blind imports", () => {
    const permissions = read("src/security/permissions.ts");
    const security = read("src/security/device-security.ts");
    expect(permissions).toContain('requireOptionalNativeModule("ExponentImagePicker")');
    expect(security).toContain('requireOptionalNativeModule("ExpoLocalAuthentication")');
    const forms = read("src/components/circle/InteractionCreationForms.tsx");
    expect(forms).not.toContain('import("expo-image-picker")');
    expect(forms).toContain("loadImagePicker");
  });

  it("tab navigation never pushes a fresh tab navigator", () => {
    const header = read("src/components/navigation/AppHeader.tsx");
    expect(header).toContain("router.navigate(href)");
    expect(header).not.toContain("router.push(href)");
    const tabs = read("app/(tabs)/_layout.tsx");
    expect(tabs).toContain("freezeOnBlur: true");
    expect(tabs).not.toContain("href: isSuperAdmin");
  });

  it("network quick-adds search by name, email, and group", () => {
    const members = [
      NetworkMemberSchema.parse({
        id: "a",
        name: "Ada",
        email: "ada@example.com",
        shared_groups: ["Circle One"],
      }),
      NetworkMemberSchema.parse({ id: "b", name: "Ben", email: "ben@example.com" }),
    ];
    // Emails surface for quick-adds (Derrick, Dec 21); phone stays gated.
    expect(members[0].contactEmail).toBe("ada@example.com");
    expect(filterNetworkMembers(members, "ada@")).toHaveLength(1);
    expect(filterNetworkMembers(members, "circle one")).toHaveLength(1);
    expect(filterNetworkMembers(members, "")).toHaveLength(2);
    const sheet = read("src/components/dashboard/NetworkSheet.tsx");
    expect(sheet).toContain("Invite to");
    expect(sheet).toContain('action: "inviteMember"');
    expect(sheet).toContain("Web only");
  });
});
