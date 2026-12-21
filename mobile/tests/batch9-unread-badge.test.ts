import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  channelUnreadCount,
  markChannelSeen,
  newestPostTime,
  parseReadWatermarks,
  postShowsUnread,
  readMarksKey,
  serializeReadWatermarks,
  type ReadablePost,
} from "../src/features/feed/feed-interactions";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const post = (created_date: string, user_id = "other"): ReadablePost => ({ created_date, user_id });
const posts = [post("2026-12-20T10:00:00Z"), post("2026-12-20T11:00:00Z"), post("2026-12-20T12:00:00Z")];

describe("Batch 9 unread badge logic", () => {
  it("badge counts only posts past the seen watermark", () => {
    const marks = markChannelSeen({}, "everyone", posts.slice(0, 2));
    expect(marks.everyone).toBe(newestPostTime(posts.slice(0, 2)));
    expect(
      channelUnreadCount({ posts, serverUnread: 3, watermark: marks.everyone, viewing: false }),
    ).toBe(1);
  });

  it("clears once seen, even if the server count never drops", () => {
    const marks = markChannelSeen({}, "everyone", posts);
    expect(
      channelUnreadCount({ posts, serverUnread: 3, watermark: marks.everyone, viewing: false }),
    ).toBe(0);
    // Reload: same posts, same stale server count, persisted watermark.
    const restored = parseReadWatermarks(serializeReadWatermarks(marks));
    expect(
      channelUnreadCount({ posts, serverUnread: 3, watermark: restored.everyone, viewing: false }),
    ).toBe(0);
  });

  it("new posts after the watermark increment the badge again", () => {
    const marks = markChannelSeen({}, "everyone", posts);
    const withNew = [...posts, post("2026-12-20T13:00:00Z"), post("2026-12-20T14:00:00Z")];
    expect(
      channelUnreadCount({ posts: withNew, serverUnread: 5, watermark: marks.everyone, viewing: false }),
    ).toBe(2);
  });

  it("never badges the channel being viewed or the member's own posts", () => {
    expect(channelUnreadCount({ posts, serverUnread: 3, viewing: true })).toBe(0);
    const mine = [post("2026-12-20T10:00:00Z", "me"), post("2026-12-20T11:00:00Z", "other")];
    expect(channelUnreadCount({ posts: mine, serverUnread: 2, viewing: false, userId: "me" })).toBe(1);
    expect(postShowsUnread({ ...mine[0], unread: true }, 0, "me")).toBe(false);
  });

  it("trusts a lower server count (read on web) and falls back without posts", () => {
    expect(channelUnreadCount({ posts, serverUnread: 0, viewing: false })).toBe(0);
    expect(channelUnreadCount({ posts, serverUnread: 1, viewing: false })).toBe(1);
    expect(channelUnreadCount({ serverUnread: 4, viewing: false })).toBe(4);
    expect(channelUnreadCount({ viewing: false })).toBe(0);
    expect(channelUnreadCount({ posts, viewing: false })).toBe(3);
  });

  it("watermarks never regress and survive a corrupt store", () => {
    const marks = markChannelSeen({}, "everyone", posts);
    expect(markChannelSeen(marks, "everyone", posts.slice(0, 1))).toBe(marks);
    expect(markChannelSeen(marks, "admin", [])).toBe(marks);
    expect(parseReadWatermarks(null)).toEqual({});
    expect(parseReadWatermarks("not json")).toEqual({});
    expect(parseReadWatermarks('{"everyone":"soon","admin":-5,"co_leader":123}')).toEqual({
      co_leader: 123,
    });
  });

  it("persistence key is scoped by user, environment, and environment id", () => {
    expect(readMarksKey("u1", "circle", "c1")).not.toBe(readMarksKey("u2", "circle", "c1"));
    expect(readMarksKey("u1", "circle", "c1")).not.toBe(readMarksKey("u1", "club", "c1"));
    expect(readMarksKey("u1", "circle", "c1")).not.toBe(readMarksKey("u1", "circle", "c2"));
    expect(readMarksKey(undefined, "circle", "c1")).toContain("anonymous");
  });

  it("unread dot follows the watermark, not just the server flag", () => {
    const marks = markChannelSeen({}, "everyone", posts);
    expect(postShowsUnread({ ...posts[0], unread: true }, marks.everyone)).toBe(false);
    expect(postShowsUnread({ ...post("2026-12-20T13:00:00Z"), unread: true }, marks.everyone)).toBe(true);
    expect(postShowsUnread({ ...posts[0], unread: false }, 0)).toBe(false);
  });
});

describe("Batch 9 unread badge wiring", () => {
  it("marks read on channel view locally and via the existing manage action", () => {
    const screen = read("src/components/circle/CircleCommunityScreen.tsx");
    expect(screen).toContain('action:"feedMarkRead"');
    expect(screen).toContain("markChannelSeen(marks,channel,feedPosts)");
    expect(screen).toContain("AsyncStorage.setItem(marksKey,serializeReadWatermarks(next))");
    expect(screen).toContain("AsyncStorage.getItem(marksKey)");
    expect(screen).toContain("channelUnreadCount({");
    expect(screen).toContain("viewing:view===tab.key");
    // Badge waits for persisted marks so seen posts never flash red on reload.
    expect(screen).toContain("!marksLoaded");
    // All channel feeds load so every tab's badge can count real posts.
    expect(screen).toContain("FEED_CHANNELS.map(ch=>({queryKey:qk(userId,ref,`feed-${ch}`)");
    expect(screen).not.toContain('enabled:view==="polls"');
  });
});
