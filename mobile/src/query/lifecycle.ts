// Batch 12 lifecycle rules (Derrick Dec 21 screenshot 6): taking a
// screenshot, a call banner, or Control Center flips iOS AppState to
// "inactive" and back. That must be a complete no-op — no focus change,
// no refetch, no privacy cover, no remount. Only a true background stay
// past the threshold counts as a return worth refreshing for, and even
// then data refreshes in place; navigation/scroll/form state never reset.
export type AppPhase = "active" | "inactive" | "background" | "unknown" | "extension";

export const BACKGROUND_REFRESH_THRESHOLD_MS = 30_000;

export type LifecycleDecision = {
  /** Treat queries as focused (refetch-on-focus may fire). */
  focused: boolean;
  /** This transition is a genuine return from background. */
  returnedFromBackground: boolean;
  /** Background stay was long enough to justify a data refresh. */
  shouldRefresh: boolean;
};

export function lifecycleDecision(
  previous: AppPhase,
  next: AppPhase,
  backgroundedAt: number | null,
  now: number,
): LifecycleDecision {
  if (next === "inactive") {
    // Screenshot / call banner / Control Center: change nothing.
    return { focused: true, returnedFromBackground: false, shouldRefresh: false };
  }
  if (next === "background") {
    return { focused: false, returnedFromBackground: false, shouldRefresh: false };
  }
  if (next === "active") {
    if (previous === "background") {
      const awayMs = backgroundedAt == null ? Number.POSITIVE_INFINITY : now - backgroundedAt;
      return {
        focused: true,
        returnedFromBackground: true,
        shouldRefresh: awayMs >= BACKGROUND_REFRESH_THRESHOLD_MS,
      };
    }
    // inactive -> active (screenshot saved, banner dismissed): no-op.
    return { focused: true, returnedFromBackground: false, shouldRefresh: false };
  }
  return { focused: previous === "active", returnedFromBackground: false, shouldRefresh: false };
}
