// Dashboard badge counts (Batch 10 fix 2, Derrick Dec 21 2026).
//
// The Circle dashboard badge must mean the same thing as the detail
// screen behind it:
// - Feed: unread feed posts, new comments on my posts, or replies to my
//   comments. Nothing new means no badge, even if a server count lags.
// - Tasks: incomplete tasks assigned to me. A task I created for other
//   people, or one I already completed, never badges.
// - Meetings: upcoming meetings I have not seen yet. A past meeting
//   never badges.
//
// Counts derive from the same payloads the detail screens render, plus
// the per-channel seen watermark the feed screen persists, so dashboard
// and detail cannot disagree.

export type BadgePost = {
  user_id?: string;
  created_date: string;
  comments?: readonly BadgeComment[];
};
export type BadgeComment = {
  user_id?: string;
  created_date: string;
  replies?: readonly BadgeComment[];
};

const time = (value: string | null | undefined): number => {
  const parsed = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
};

export function feedBadgeCount(input: {
  /** Posts per channel, keyed by channel, as the feed screen loads them. */
  channels: Partial<Record<string, readonly BadgePost[] | undefined>>;
  /** Seen-through watermark per channel (newest post time viewed). */
  watermarks?: Partial<Record<string, number>>;
  userId?: string;
}): number {
  let count = 0;
  for (const [channel, posts] of Object.entries(input.channels)) {
    if (!posts) continue;
    const watermark = input.watermarks?.[channel] ?? 0;
    for (const post of posts) {
      const mine = Boolean(input.userId && post.user_id === input.userId);
      // Unread post from someone else, past what I have seen.
      if (!mine && time(post.created_date) > watermark) count += 1;
      for (const comment of post.comments ?? []) {
        const commentMine = Boolean(
          input.userId && comment.user_id === input.userId,
        );
        // New comment on my post.
        if (mine && !commentMine && time(comment.created_date) > watermark) {
          count += 1;
        }
        for (const reply of comment.replies ?? []) {
          const replyMine = Boolean(
            input.userId && reply.user_id === input.userId,
          );
          // Reply to my comment.
          if (
            commentMine &&
            !replyMine &&
            time(reply.created_date) > watermark
          ) {
            count += 1;
          }
        }
      }
    }
  }
  return count;
}

export type BadgeTask = {
  created_by_user_id?: string;
  status?: string;
  my_status?: string | null;
  my_assignment?: { status?: string; completed_at?: string | null } | null;
};

const COMPLETED = new Set(["completed", "complete", "done", "closed"]);

export function taskBadgeCount(tasks: readonly BadgeTask[]): number {
  return tasks.filter((task) => {
    const assignment = task.my_assignment;
    // Not assigned to me: never badges, including tasks I created.
    if (!assignment && !task.my_status) return false;
    if (assignment?.completed_at) return false;
    const status = (assignment?.status ?? task.my_status ?? "")
      .trim()
      .toLowerCase();
    return !COMPLETED.has(status);
  }).length;
}

export type BadgeMeeting = {
  meeting_at?: string;
  unread?: boolean;
};

export function meetingBadgeCount(
  meetings: readonly BadgeMeeting[],
  now: number = Date.now(),
): number {
  return meetings.filter((meeting) => {
    if (!meeting.unread) return false;
    const at = time(meeting.meeting_at);
    // Undated meetings keep the server unread flag; past ones never badge.
    return at === 0 || at >= now;
  }).length;
}
