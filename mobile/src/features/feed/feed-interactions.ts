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

/**
 * Neutral dark viewer backdrop (Batch 9). The stage, image container, and
 * letterbox all use this one color, so any bright color in the viewer is the
 * photo's own pixels (e.g. a Robinhood share card), never app chrome bleeding
 * through a transparent modal.
 */
export const VIEWER_BACKDROP = "#0A0A0A";

export type ViewerTransform = { scale: number; x: number; y: number };
export type TouchPoint = { x: number; y: number };
export const identityTransform: ViewerTransform = { scale: 1, x: 0, y: 0 };

export const centroid = (a: TouchPoint, b: TouchPoint): TouchPoint => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});
export const pointDistance = (a: TouchPoint, b: TouchPoint): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

/**
 * One incremental pinch step. Zoom is anchored on the fingers' centroid
 * (relative to the viewport center, matching the transform origin) and the
 * centroid's own movement pans, so spreading, closing, and dragging with two
 * fingers all track without jumps. Feeding each move event's previous and
 * current finger geometry keeps the math stateless and testable.
 */
export function pinchTransform(
  prev: ViewerTransform,
  prevA: TouchPoint,
  prevB: TouchPoint,
  a: TouchPoint,
  b: TouchPoint,
  viewport: { width: number; height: number },
): ViewerTransform {
  const scale = pinchScale(prev.scale, pointDistance(prevA, prevB), pointDistance(a, b));
  const from = centroid(prevA, prevB);
  const to = centroid(a, b);
  const ratio = prev.scale > 0 ? scale / prev.scale : 1;
  // Keep the photo point under the old centroid under the new centroid:
  // screen = center + t + scale * p  =>  t' = to - ratio * (from - t).
  const x = to.x - viewport.width / 2 - ratio * (from.x - viewport.width / 2 - prev.x);
  const y = to.y - viewport.height / 2 - ratio * (from.y - viewport.height / 2 - prev.y);
  return {
    scale,
    x: clampPan(x, viewport.width, scale),
    y: clampPan(y, viewport.height, scale),
  };
}

/** One incremental one-finger pan step while zoomed, clamped to the edges. */
export function panTransform(
  prev: ViewerTransform,
  dx: number,
  dy: number,
  viewport: { width: number; height: number },
): ViewerTransform {
  return {
    scale: prev.scale,
    x: clampPan(prev.x + dx, viewport.width, prev.scale),
    y: clampPan(prev.y + dy, viewport.height, prev.scale),
  };
}

/** Double-tap: zoom in centered on the tap point, or back out to identity. */
export function doubleTapTransform(
  prev: ViewerTransform,
  tap: TouchPoint,
  viewport: { width: number; height: number },
): ViewerTransform {
  const target = nextDoubleTapScale(prev.scale);
  if (target === MIN_SCALE) return { ...identityTransform };
  const ratio = target / prev.scale;
  const x = tap.x - viewport.width / 2 - ratio * (tap.x - viewport.width / 2 - prev.x);
  const y = tap.y - viewport.height / 2 - ratio * (tap.y - viewport.height / 2 - prev.y);
  return {
    scale: target,
    x: clampPan(x, viewport.width, target),
    y: clampPan(y, viewport.height, target),
  };
}

export const TAP_MAX_MOVE = 12;
export const TAP_MAX_MS = 300;
export const DOUBLE_TAP_MS = 350;
export const DOUBLE_TAP_MAX_GAP = 72;

/** A release counts as a tap only if it was quick and barely moved. */
export const isTap = (moved: number, durationMs: number): boolean =>
  moved <= TAP_MAX_MOVE && durationMs <= TAP_MAX_MS;

/** Second tap close in time and place to the first is a double-tap. */
export function isDoubleTap(
  last: { at: number; x: number; y: number } | null,
  tap: TouchPoint,
  now: number,
): boolean {
  if (!last) return false;
  return (
    now - last.at <= DOUBLE_TAP_MS &&
    Math.hypot(tap.x - last.x, tap.y - last.y) <= DOUBLE_TAP_MAX_GAP
  );
}

// --- Channel unread badges --------------------------------------------------
// The server sends an unread map plus a feedMarkRead manage action, but the
// badge must clear the moment a channel is seen and must not resurrect on
// reload if the server count lags. So the client also keeps a per-channel
// "seen through" watermark (newest post time viewed), persisted locally and
// scoped by user + environment + environment id. The badge is the smaller of
// the server count and the locally-unseen posts: a stale server count can
// never re-badge seen posts, and posts read elsewhere (server count lower)
// never badge either. New posts after the watermark increment it again.

export type FeedChannel = "everyone" | "co_leader" | "admin";
export const FEED_CHANNELS: FeedChannel[] = ["everyone", "co_leader", "admin"];
export type ReadWatermarks = Partial<Record<FeedChannel, number>>;
export type ReadablePost = { created_date: string; user_id?: string };

export const postTime = (post: ReadablePost): number => {
  const t = new Date(post.created_date).getTime();
  return Number.isFinite(t) ? t : 0;
};

export const newestPostTime = (posts: readonly ReadablePost[]): number =>
  posts.reduce((max, post) => Math.max(max, postTime(post)), 0);

/** Mark a channel seen through its newest post; watermarks never regress. */
export function markChannelSeen(
  marks: ReadWatermarks,
  channel: FeedChannel,
  posts: readonly ReadablePost[],
): ReadWatermarks {
  const seen = Math.max(marks[channel] ?? 0, newestPostTime(posts));
  return seen === (marks[channel] ?? 0) ? marks : { ...marks, [channel]: seen };
}

export function channelUnreadCount(input: {
  posts?: readonly ReadablePost[] | null;
  serverUnread?: number | null;
  watermark?: number;
  viewing: boolean;
  userId?: string;
}): number {
  if (input.viewing) return 0;
  const server =
    typeof input.serverUnread === "number" && Number.isFinite(input.serverUnread)
      ? Math.max(0, Math.floor(input.serverUnread))
      : undefined;
  if (!input.posts) return server ?? 0;
  const watermark = input.watermark ?? 0;
  const local = input.posts.filter(
    (post) =>
      postTime(post) > watermark &&
      !(input.userId && post.user_id && post.user_id === input.userId),
  ).length;
  return server === undefined ? local : Math.min(server, local);
}

/** A post's unread dot shows only while it is past the seen watermark. */
export const postShowsUnread = (
  post: ReadablePost & { unread?: boolean },
  watermark?: number,
  userId?: string,
): boolean =>
  Boolean(post.unread) &&
  postTime(post) > (watermark ?? 0) &&
  !(userId && post.user_id && post.user_id === userId);

export const readMarksKey = (userId: string | undefined, environment: string, environmentId: string): string =>
  `feed-read-marks:v1:${userId ?? "anonymous"}:${environment}:${environmentId}`;

export function parseReadWatermarks(raw: string | null): ReadWatermarks {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const marks: ReadWatermarks = {};
    for (const channel of FEED_CHANNELS) {
      const value = parsed?.[channel];
      if (typeof value === "number" && Number.isFinite(value) && value > 0) marks[channel] = value;
    }
    return marks;
  } catch {
    return {};
  }
}

export const serializeReadWatermarks = (marks: ReadWatermarks): string => JSON.stringify(marks);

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
