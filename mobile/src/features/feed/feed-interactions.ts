// Pure logic for the feed photo viewer and comment threads (Batch 8B).
// Kept free of React Native so gesture decisions and ordering are unit-testable.

export type ViewerPhoto = { uri: string; label: string };
export type ViewerState = { photo: ViewerPhoto | null };

export const closedViewer: ViewerState = { photo: null };
export function openPhoto(uri: string, label: string): ViewerState {
  return uri ? { photo: { uri, label: label || "Photo" } } : closedViewer;
}
export function closePhoto(): ViewerState {
  return closedViewer;
}
export const isViewerOpen = (state: ViewerState): boolean => state.photo !== null;

export const MIN_SCALE = 1;
export const MAX_SCALE = 4;
export const DOUBLE_TAP_SCALE = 2.5;
/** At or below this scale the photo counts as unzoomed: drag dismisses instead of panning. */
export const UNZOOMED_SCALE = 1.02;

export const clampScale = (scale: number): number =>
  Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number.isFinite(scale) ? scale : MIN_SCALE));

/** Pinch: spread fingers (distance grows) zooms in, pinch together zooms out. */
export function pinchScale(startScale: number, startDistance: number, distance: number): number {
  if (!(startDistance > 0) || !(distance > 0)) return clampScale(startScale);
  return clampScale(startScale * (distance / startDistance));
}

export const touchDistance = (
  a: { pageX: number; pageY: number },
  b: { pageX: number; pageY: number },
): number => Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);

/** Keep a zoomed photo from panning past its own edges. */
export function clampPan(value: number, viewport: number, scale: number): number {
  const limit = Math.max(0, (viewport * (clampScale(scale) - 1)) / 2);
  return Math.min(limit, Math.max(-limit, value));
}

export const DISMISS_DISTANCE = 110;
export const DISMISS_VELOCITY = 0.65;

/**
 * Discord-style dismiss: an unzoomed photo dragged far enough up/down, or
 * flicked vertically, closes. A zoomed photo pans instead, so it never dismisses.
 */
export function shouldDismiss(dy: number, vy: number, scale: number): boolean {
  if (scale > UNZOOMED_SCALE) return false;
  return Math.abs(dy) >= DISMISS_DISTANCE || (Math.abs(dy) >= 40 && Math.abs(vy) >= DISMISS_VELOCITY);
}

/** Background fades as the photo is dragged toward dismissal. */
export const dismissBackdropOpacity = (dy: number): number =>
  Math.max(0.35, 1 - Math.abs(dy) / 420);

export const nextDoubleTapScale = (scale: number): number =>
  scale > UNZOOMED_SCALE ? MIN_SCALE : DOUBLE_TAP_SCALE;

// --- Comments ---------------------------------------------------------------

export type CommentSort = "recent" | "popular";

export type SortableComment = {
  id: string;
  created_date: string;
  reactions?: { total?: number; counts?: Record<string, number> } | null;
  replies?: unknown[] | null;
};

export function reactionTotal(comment: SortableComment): number {
  const total = comment.reactions?.total;
  if (typeof total === "number" && Number.isFinite(total)) return total;
  return Object.values(comment.reactions?.counts ?? {}).reduce(
    (sum, n) => sum + (Number.isFinite(n) ? n : 0),
    0,
  );
}

/** Popularity = reactions + replies, per spec. */
export const commentPopularity = (comment: SortableComment): number =>
  reactionTotal(comment) + (comment.replies?.length ?? 0);

const time = (comment: SortableComment): number => {
  const t = new Date(comment.created_date).getTime();
  return Number.isFinite(t) ? t : 0;
};

/**
 * Order top-level comments. Most recent: newest first. Popular: most
 * reactions+replies first, ties broken by newest, then id for stability.
 * Replies stay nested under their parent and are not reordered here.
 * Input is not mutated.
 */
export function sortComments<T extends SortableComment>(comments: readonly T[], sort: CommentSort): T[] {
  return [...comments].sort((a, b) => {
    if (sort === "popular") {
      const byPopularity = commentPopularity(b) - commentPopularity(a);
      if (byPopularity !== 0) return byPopularity;
    }
    const byTime = time(b) - time(a);
    return byTime !== 0 ? byTime : a.id.localeCompare(b.id);
  });
}

/** Comments start collapsed; the toggle is the only way in. */
export const commentsDefaultExpanded = false;
export const toggleComments = (expanded: boolean): boolean => !expanded;

/** Total shown on the toggle: server count when present, else counted locally. */
export function commentToggleCount(
  serverCount: number | undefined,
  comments: readonly SortableComment[],
): number {
  if (typeof serverCount === "number" && serverCount > 0) return serverCount;
  return comments.reduce((sum, c) => sum + 1 + (c.replies?.length ?? 0), 0);
}

export function commentToggleLabel(expanded: boolean, count: number, canComment: boolean): string {
  if (expanded) return "Hide comments";
  if (count === 0) return canComment ? "Add a comment" : "No comments";
  return `View ${count} comment${count === 1 ? "" : "s"}`;
}
