import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  doubleTapTransform,
  identityTransform,
  isDoubleTap,
  isTap,
  panTransform,
  pinchTransform,
  VIEWER_BACKDROP,
} from "../src/features/feed/feed-interactions";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const viewport = { width: 400, height: 800 };

describe("Batch 9 photo viewer gesture math", () => {
  it("pinch spread zooms in anchored on the fingers, pinch together zooms out", () => {
    // Fingers 100px apart centered on screen spread to 200px: 2x, no drift.
    const zoomed = pinchTransform(
      identityTransform,
      { x: 150, y: 400 },
      { x: 250, y: 400 },
      { x: 100, y: 400 },
      { x: 300, y: 400 },
      viewport,
    );
    expect(zoomed).toEqual({ scale: 2, x: 0, y: 0 });
    // Closing back to 100px returns to identity.
    const back = pinchTransform(
      zoomed,
      { x: 100, y: 400 },
      { x: 300, y: 400 },
      { x: 150, y: 400 },
      { x: 250, y: 400 },
      viewport,
    );
    expect(back).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it("pinch clamps at 4x and two-finger drag pans while pinching", () => {
    const maxed = pinchTransform(
      { scale: 3, x: 0, y: 0 },
      { x: 150, y: 400 },
      { x: 250, y: 400 },
      { x: 0, y: 400 },
      { x: 400, y: 400 },
      viewport,
    );
    expect(maxed.scale).toBe(4);
    // Same spread, centroid moves right 40: photo follows the fingers.
    const dragged = pinchTransform(
      { scale: 2, x: 0, y: 0 },
      { x: 100, y: 400 },
      { x: 300, y: 400 },
      { x: 140, y: 400 },
      { x: 340, y: 400 },
      viewport,
    );
    expect(dragged).toEqual({ scale: 2, x: 40, y: 0 });
  });

  it("off-center pinch zooms toward the fingers, not the screen center", () => {
    // Pinch around a point right of center: photo shifts left as it grows so
    // the point under the fingers stays under the fingers.
    const zoomed = pinchTransform(
      identityTransform,
      { x: 250, y: 400 },
      { x: 350, y: 400 },
      { x: 200, y: 400 },
      { x: 400, y: 400 },
      viewport,
    );
    expect(zoomed.scale).toBe(2);
    expect(zoomed.x).toBeLessThan(0);
  });

  it("one-finger pan is incremental and clamped to the zoomed edges", () => {
    const panned = panTransform({ scale: 2, x: 0, y: 0 }, 30, -50, viewport);
    expect(panned).toEqual({ scale: 2, x: 30, y: -50 });
    const clamped = panTransform(panned, 9999, 9999, viewport);
    expect(clamped.x).toBe(200); // (400 * (2-1)) / 2
    expect(clamped.y).toBe(400); // (800 * (2-1)) / 2
  });

  it("double-tap zooms to the tap point and back out to identity", () => {
    const zoomed = doubleTapTransform(identityTransform, { x: 200, y: 400 }, viewport);
    expect(zoomed).toEqual({ scale: 2.5, x: 0, y: 0 });
    const corner = doubleTapTransform(identityTransform, { x: 400, y: 800 }, viewport);
    expect(corner.scale).toBe(2.5);
    expect(corner.x).toBeLessThan(0);
    expect(corner.y).toBeLessThan(0);
    expect(doubleTapTransform(zoomed, { x: 200, y: 400 }, viewport)).toEqual(identityTransform);
  });

  it("tap and double-tap detection tolerates normal finger jitter", () => {
    expect(isTap(8, 180)).toBe(true);
    expect(isTap(40, 180)).toBe(false); // drag, not a tap
    expect(isTap(4, 900)).toBe(false); // long press, not a tap
    const first = { at: 1000, x: 200, y: 400 };
    expect(isDoubleTap(first, { x: 214, y: 388 }, 1300)).toBe(true);
    expect(isDoubleTap(first, { x: 200, y: 400 }, 2000)).toBe(false); // too slow
    expect(isDoubleTap(first, { x: 60, y: 120 }, 1200)).toBe(false); // too far
    expect(isDoubleTap(null, { x: 200, y: 400 }, 1200)).toBe(false);
  });
});

describe("Batch 9 photo viewer wiring", () => {
  it("stage is opaque neutral dark with contain-fit and no fade delays", () => {
    const viewer = read("src/components/feed/PhotoViewer.tsx");
    expect(VIEWER_BACKDROP).toBe("#0A0A0A");
    expect(viewer).toContain("backgroundColor: VIEWER_BACKDROP");
    expect(viewer).toContain('resizeMode="contain"');
    expect(viewer).toContain('animationType="none"'); // immediate open
    expect(viewer).toContain("fadeDuration={0}");
    expect(viewer).not.toContain("#68B957"); // no brand green anywhere in the viewer
    expect(viewer).not.toContain("colors.leaf");
    expect(viewer).not.toContain("colors.lime");
  });

  it("gestures claim the responder and never yield it mid-pinch", () => {
    const viewer = read("src/components/feed/PhotoViewer.tsx");
    expect(viewer).toContain("onStartShouldSetResponder={() => true}");
    expect(viewer).toContain("onMoveShouldSetResponder={() => true}");
    expect(viewer).toContain("onResponderTerminationRequest={() => false}");
    expect(viewer).toContain("pinchTransform(");
    expect(viewer).toContain('accessibilityLabel="Close photo"');
    expect(viewer).toContain("hitSlop={16}");
  });

  it("feed photos have a larger hit area, no press delay, and prefetch", () => {
    const circle = read("src/components/circle/CircleCommunityScreen.tsx");
    expect(circle).toContain("hitSlop={10} pressRetentionOffset={28}");
    expect(circle).toContain("Image.prefetch(resolved.data)");
    const social = read("src/components/social/SocialCard.tsx");
    expect(social).toContain("hitSlop={8} pressRetentionOffset={28}");
    expect(social).toContain("Image.prefetch(item.imageUrl)");
    const article = read("app/social/[contentId].tsx");
    expect(article).toContain("hitSlop={10} pressRetentionOffset={28}");
  });
});
