import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  clampPan,
  clampScale,
  closePhoto,
  commentPopularity,
  commentToggleCount,
  commentToggleLabel,
  commentsDefaultExpanded,
  dismissBackdropOpacity,
  isViewerOpen,
  nextDoubleTapScale,
  openPhoto,
  pinchScale,
  shouldDismiss,
  sortComments,
  toggleComments,
} from "../src/features/feed/feed-interactions";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

describe("Batch 8 photo viewer open/close logic", () => {
  it("opens with the tapped photo and closes back to the feed", () => {
    const open = openPhoto("https://signed.example/p.jpg", "Post photo");
    expect(isViewerOpen(open)).toBe(true);
    expect(open.photo).toEqual({ uri: "https://signed.example/p.jpg", label: "Post photo" });
    expect(isViewerOpen(closePhoto())).toBe(false);
    expect(closePhoto().photo).toBeNull();
  });
  it("never opens without a uri and defaults the label", () => {
    expect(isViewerOpen(openPhoto("", "x"))).toBe(false);
    expect(openPhoto("https://x/y.jpg", "").photo?.label).toBe("Photo");
  });
  it("pinch spread zooms in, pinch together zooms out, clamped 1x-4x", () => {
    expect(pinchScale(1, 100, 200)).toBe(2);
    expect(pinchScale(2, 200, 100)).toBe(1);
    expect(pinchScale(1, 100, 1000)).toBe(4);
    expect(pinchScale(1, 100, 10)).toBe(1);
    expect(pinchScale(2, 0, 100)).toBe(2);
    expect(clampScale(Number.NaN)).toBe(1);
  });
  it("drag up/down dismisses only while unzoomed; zoomed drags pan", () => {
    expect(shouldDismiss(140, 0, 1)).toBe(true);
    expect(shouldDismiss(-140, 0, 1)).toBe(true);
    expect(shouldDismiss(60, 0.9, 1)).toBe(true); // flick
    expect(shouldDismiss(60, 0.1, 1)).toBe(false); // short slow drag springs back
    expect(shouldDismiss(300, 2, 2.5)).toBe(false); // zoomed: pan, never dismiss
    expect(dismissBackdropOpacity(0)).toBe(1);
    expect(dismissBackdropOpacity(420)).toBeLessThan(0.5);
  });
  it("pan is clamped to the zoomed photo's edges and double-tap toggles zoom", () => {
    expect(clampPan(9999, 400, 2)).toBe(200);
    expect(clampPan(-9999, 400, 2)).toBe(-200);
    expect(clampPan(50, 400, 1)).toBe(0);
    expect(nextDoubleTapScale(1)).toBe(2.5);
    expect(nextDoubleTapScale(2.5)).toBe(1);
  });
});

const comment = (
  id: string,
  created_date: string,
  total: number,
  replies = 0,
) => ({
  id,
  created_date,
  reactions: { total, counts: {} },
  replies: Array.from({ length: replies }, (_, i) => ({ id: `${id}-r${i}` })),
});

describe("Batch 8 comment collapse and sort", () => {
  it("comments are collapsed by default and the toggle flips state", () => {
    expect(commentsDefaultExpanded).toBe(false);
    expect(toggleComments(false)).toBe(true);
    expect(toggleComments(true)).toBe(false);
  });
  it("toggle label carries the count", () => {
    expect(commentToggleLabel(false, 3, true)).toBe("View 3 comments");
    expect(commentToggleLabel(false, 1, true)).toBe("View 1 comment");
    expect(commentToggleLabel(false, 0, true)).toBe("Add a comment");
    expect(commentToggleLabel(false, 0, false)).toBe("No comments");
    expect(commentToggleLabel(true, 3, true)).toBe("Hide comments");
    expect(commentToggleCount(7, [comment("a", "2026-12-20", 0, 2)])).toBe(7);
    expect(commentToggleCount(0, [comment("a", "2026-12-20", 0, 2), comment("b", "2026-12-19", 0)])).toBe(4);
  });
  it("Most recent sorts newest first without mutating input", () => {
    const input = [
      comment("old", "2026-12-18T10:00:00Z", 99),
      comment("new", "2026-12-20T10:00:00Z", 0),
      comment("mid", "2026-12-19T10:00:00Z", 5),
    ];
    expect(sortComments(input, "recent").map((c) => c.id)).toEqual(["new", "mid", "old"]);
    expect(input.map((c) => c.id)).toEqual(["old", "new", "mid"]);
  });
  it("Popular sorts by reactions + replies, ties by newest", () => {
    const input = [
      comment("reactions-only", "2026-12-18T10:00:00Z", 5, 0), // 5
      comment("replies-heavy", "2026-12-17T10:00:00Z", 1, 6), // 7
      comment("tie-newer", "2026-12-20T10:00:00Z", 3, 2), // 5, newer than reactions-only
      comment("quiet", "2026-12-20T11:00:00Z", 0, 0), // 0 despite being newest
    ];
    expect(commentPopularity(input[1])).toBe(7);
    expect(sortComments(input, "popular").map((c) => c.id)).toEqual([
      "replies-heavy",
      "tie-newer",
      "reactions-only",
      "quiet",
    ]);
  });
  it("popularity falls back to summed reaction counts and tolerates gaps", () => {
    expect(
      commentPopularity({ id: "x", created_date: "", reactions: { counts: { like: 2, love: 3 } }, replies: [{}] }),
    ).toBe(6);
    expect(commentPopularity({ id: "y", created_date: "not-a-date" })).toBe(0);
    expect(sortComments([{ id: "b", created_date: "" }, { id: "a", created_date: "" }], "recent").map((c) => c.id)).toEqual(["a", "b"]);
  });
});

describe("Batch 8 feed wiring", () => {
  it("Circle and Club share the feed screen with viewer + collapsed comments", () => {
    const screen = read("src/components/circle/CircleCommunityScreen.tsx");
    expect(screen).toContain("PhotoViewer");
    expect(screen).toContain("openPhoto(resolved.data");
    expect(screen).toContain("useState(commentsDefaultExpanded)");
    expect(screen).toContain("sortComments(post.comments,sort)");
    expect(screen).toContain('"Most recent"');
    expect(screen).toContain('"Popular"');
    expect(read("app/environment/club/[environmentId]/community/[section].tsx")).toContain(
      "EnvironmentCommunityScreen",
    );
  });
  it("Social card and article images open the same viewer", () => {
    expect(read("src/components/social/SocialCard.tsx")).toContain("PhotoViewer");
    expect(read("app/social/[contentId].tsx")).toContain("PhotoViewer");
  });
  it("viewer is RN-core gestures with an accessible close button", () => {
    const viewer = read("src/components/feed/PhotoViewer.tsx");
    // Batch 9: raw touch tracking replaced PanResponder (pinch hand-off).
    expect(viewer).toContain("onResponderTerminationRequest");
    expect(viewer).toContain('accessibilityLabel="Close photo"');
    expect(viewer).toContain("backDismissible"); // Android back closes via CoSharesSheet
    expect(viewer).not.toContain("from \"react-native-gesture-handler\"");
    expect(viewer).not.toContain("from \"react-native-reanimated\"");
  });
});
