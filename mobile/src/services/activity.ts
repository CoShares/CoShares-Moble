// Activity Ledger client (Batch 10, Dec 21 2026).
//
// One reusable service is the ONLY mobile caller of the Base44
// `activityRecord` function. Screens and features call `recordActivity` /
// `recordActivityView`; they never invoke the function directly, so moving
// off Base44 later means changing this file, not every screen.
//
// Contract (Derrick, Dec 21 2026): the server stamps event_id, member_id,
// member_name, category, recorded_at and dedupe_key from the signed-in
// session. The client never sends identity, amounts, balances, or content
// (no post text, no report contents). Payment/contribution confirmations
// are server-only actions and are rejected from a device, so the registry
// below deliberately contains no money-movement confirmation key; the
// client may only record that a checkout/contribution was STARTED.
//
// Recording is fire-and-forget: a failure here never interrupts the member,
// never throws into the UI, and never retries in a storm. Events batch
// (max 50 per call, the server cap) and flush on interval, on queue size,
// and when the app backgrounds. Every event gets its dedupe_key once, at
// enqueue time, and keeps it across retries and app restarts (the queue is
// persisted), so a replay is reported as duplicates, never double rows.
// This module is deliberately React-Native-free so it can be unit tested
// and imported from the auth adapter without dragging the native runtime
// in. The app shell registers platform/version/background hooks once via
// configureActivity (see activity-native.ts).
let configuredPlatform = "ios";
let configuredVersion: string | undefined;
export function configureActivity(config: {
  platform?: string;
  version?: string;
}): void {
  if (config.platform) configuredPlatform = config.platform;
  if (config.version) configuredVersion = config.version;
}

/**
 * Canonical action registry. Web and mobile must use these exact
 * snake_case keys for the same member action; only source_platform
 * changes. Add new keys here first, then wire the call site.
 */
export const ACTIVITY_ACTIONS = [
  // Account
  "signed_in",
  "signed_out",
  "settings_changed",
  "privacy_switch_changed",
  "account_deletion_requested",
  // Brokerage (client-safe halves only; completions are server facts)
  "brokerage_connect_started",
  "brokerage_sync_started",
  "brokerage_disconnect_requested",
  "participating_accounts_changed",
  // Environment views
  "dashboard_viewed",
  "solo_viewed",
  "circle_viewed",
  "club_viewed",
  "community_viewed",
  "organization_viewed",
  "social_feed_viewed",
  "comparison_viewed",
  "closed_positions_viewed",
  "holdings_viewed",
  "watchlist_viewed",
  // Feed / interaction
  "post_created",
  "comment_created",
  "reaction_added",
  "poll_created",
  "poll_voted",
  "idea_shared",
  // Tasks / meetings
  "task_created",
  "task_completed",
  "task_message_sent",
  "meeting_scheduled",
  "meeting_joined",
  // Membership
  "member_invited",
  "invite_accepted",
  "join_request_approved",
  "comparison_mode_changed",
  // Reports / Coach
  "report_opened",
  "report_exported",
  "coach_asked",
  // Social editorial
  "article_opened",
  "article_saved",
  "article_unsaved",
  "article_reaction_added",
  // Money movement: STARTED only. Completed/failed/confirmed are
  // server-only and must never be sent from a device.
  "checkout_started",
  "contribution_started",
] as const;

export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

export type ActivityEnvironmentType =
  | "account"
  | "solo"
  | "circle"
  | "club"
  | "community"
  | "organization"
  | "social";

export type ActivityEventInput = {
  action: ActivityAction;
  environmentType?: ActivityEnvironmentType;
  environmentId?: string;
  environmentName?: string;
  referenceType?: string;
  referenceId?: string;
  /** Small enum-like facts only (channel, report type). Sanitized below. */
  details?: Record<string, string | number | boolean>;
};

export type ActivityEvent = {
  action: ActivityAction;
  environment_type?: ActivityEnvironmentType;
  environment_id?: string;
  environment_name?: string;
  occurred_at: string;
  session_id: string;
  device_type: string;
  source_version?: string;
  reference_type?: string;
  reference_id?: string;
  details?: Record<string, string | number | boolean>;
  dedupe_key: string;
};

export type ActivitySender = (payload: {
  source_platform: "ios" | "android";
  events: ActivityEvent[];
}) => Promise<unknown>;

export type ActivityStorage = {
  get: () => Promise<string | null>;
  set: (value: string) => Promise<void>;
};

export const ACTIVITY_MAX_BATCH = 50;
export const ACTIVITY_FLUSH_SIZE = 20;
export const ACTIVITY_FLUSH_INTERVAL_MS = 15_000;
/** Repeat views of the same environment record once per this window. */
export const ACTIVITY_VIEW_THROTTLE_MS = 5 * 60_000;
const QUEUE_STORAGE_KEY = "coshares.activity.queue.v1";
const MAX_QUEUE = 500;

// Detail keys that must never leave the device, even if a call site passes
// them by mistake. The server strips financial fields too; this is the
// client-side half of the same guardrail.
const FORBIDDEN_DETAIL_KEY =
  /amount|balance|value|price|cost|gain|loss|total|email|phone|name|body|text|content|title|message|prompt|token|password|account_?id|member_?id|user_?id/i;

export function sanitizeActivityDetails(
  details?: Record<string, string | number | boolean>,
): Record<string, string | number | boolean> | undefined {
  if (!details) return undefined;
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(details)) {
    if (FORBIDDEN_DETAIL_KEY.test(key)) continue;
    if (typeof value === "string") {
      const trimmed = value.trim();
      // Enum-like facts only; long strings are content, not metadata.
      if (trimmed && trimmed.length <= 64) clean[key] = trimmed;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      clean[key] = value;
    } else if (typeof value === "boolean") {
      clean[key] = value;
    }
  }
  return Object.keys(clean).length ? clean : undefined;
}

export function activitySourcePlatform(
  os: string = configuredPlatform,
): "ios" | "android" {
  return os === "android" ? "android" : "ios";
}

function randomId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return uuid;
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random()
    .toString(36)
    .slice(2)}`;
}

// One stable session id for the whole app session. A cold start is a new
// session; backgrounding and returning is not.
let sessionId: string | undefined;
export function activitySessionId(): string {
  if (!sessionId) sessionId = randomId();
  return sessionId;
}

export function buildActivityEvent(
  input: ActivityEventInput,
  now: Date = new Date(),
): ActivityEvent {
  const event: ActivityEvent = {
    action: input.action,
    occurred_at: now.toISOString(),
    session_id: activitySessionId(),
    device_type: configuredPlatform,
    // Generated once here, at enqueue time, and persisted with the queued
    // event, so every retry of this event carries the same key.
    dedupe_key: randomId(),
  };
  if (configuredVersion) event.source_version = configuredVersion;
  if (input.environmentType) event.environment_type = input.environmentType;
  if (input.environmentId) event.environment_id = input.environmentId;
  if (input.environmentName) event.environment_name = input.environmentName;
  if (input.referenceType) event.reference_type = input.referenceType;
  if (input.referenceId) event.reference_id = input.referenceId;
  const details = sanitizeActivityDetails(input.details);
  if (details) event.details = details;
  return event;
}

async function defaultSender(payload: {
  source_platform: "ios" | "android";
  events: ActivityEvent[];
}): Promise<unknown> {
  // The app's existing signed-in session; no separate key. This is the
  // same authenticated function transport every other Base44 call uses
  // (base44.functions.invoke under the hood), so identity comes from the
  // session, never from the body.
  const { invokeBase44Function } = await import(
    "../adapters/base44/transport"
  );
  return invokeBase44Function("activityRecord", { ...payload });
}

async function defaultStorage(): Promise<ActivityStorage> {
  const AsyncStorage = (
    await import("@react-native-async-storage/async-storage")
  ).default;
  return {
    get: () => AsyncStorage.getItem(QUEUE_STORAGE_KEY),
    set: (value: string) => AsyncStorage.setItem(QUEUE_STORAGE_KEY, value),
  };
}

export type ActivityRecorder = {
  record: (input: ActivityEventInput) => void;
  recordView: (input: ActivityEventInput) => void;
  flush: () => Promise<void>;
  pendingCount: () => number;
};

export function createActivityRecorder(options?: {
  sender?: ActivitySender;
  storage?: ActivityStorage | null;
  flushSize?: number;
  now?: () => number;
}): ActivityRecorder {
  const sender = options?.sender ?? defaultSender;
  const flushSize = options?.flushSize ?? ACTIVITY_FLUSH_SIZE;
  const now = options?.now ?? Date.now;
  let queue: ActivityEvent[] = [];
  let flushing: Promise<void> | undefined;
  let storage: ActivityStorage | null | undefined = options?.storage;
  let restored = false;
  const lastViewAt = new Map<string, number>();

  const persist = () => {
    void (async () => {
      try {
        if (storage === undefined) storage = await defaultStorage();
        await storage?.set(JSON.stringify(queue));
      } catch {
        // Persistence is best-effort; recording must never break the app.
      }
    })();
  };

  const restore = async () => {
    if (restored) return;
    restored = true;
    try {
      if (storage === undefined) storage = await defaultStorage();
      const raw = await storage?.get();
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const known = new Set<string>(ACTIVITY_ACTIONS);
      const restoredEvents = parsed.filter(
        (event): event is ActivityEvent =>
          Boolean(event) &&
          typeof event === "object" &&
          known.has((event as ActivityEvent).action) &&
          typeof (event as ActivityEvent).dedupe_key === "string",
      );
      // Restored events keep their original dedupe_key, so a send that
      // actually landed before the app closed replays as duplicates.
      // Merge by dedupe_key: events recorded this session were already
      // persisted, so the stored copy is the same event, not a second one.
      const byKey = new Map<string, ActivityEvent>();
      for (const event of [...restoredEvents, ...queue]) {
        byKey.set(event.dedupe_key, event);
      }
      queue = [...byKey.values()].slice(-MAX_QUEUE);
    } catch {
      // A corrupt queue is dropped, never surfaced to the member.
    }
  };

  const flush = (): Promise<void> => {
    if (flushing) return flushing;
    flushing = (async () => {
      await restore();
      while (queue.length) {
        const batch = queue.slice(0, ACTIVITY_MAX_BATCH);
        try {
          await sender({
            source_platform: activitySourcePlatform(),
            events: batch,
          });
        } catch {
          // Fire-and-forget: keep the batch queued for the next flush
          // trigger (interval, background, next burst) and stop here.
          // No retry storm, no error into the UI.
          break;
        }
        queue = queue.slice(batch.length);
        persist();
      }
    })().finally(() => {
      flushing = undefined;
    });
    return flushing;
  };

  const record = (input: ActivityEventInput) => {
    try {
      queue = [...queue, buildActivityEvent(input)].slice(-MAX_QUEUE);
      persist();
      if (queue.length >= flushSize) void flush();
    } catch {
      // Recording must never interrupt the member's action.
    }
  };

  // View rule: the same view action for the same environment records at
  // most once per ACTIVITY_VIEW_THROTTLE_MS per app session, so tabbing
  // back and forth does not spam the ledger. Leaving and returning after
  // the window counts as a new visit, which is the intelligence we want.
  const recordView = (input: ActivityEventInput) => {
    const key = `${input.action}:${input.environmentType ?? ""}:${
      input.environmentId ?? ""
    }:${input.referenceId ?? ""}`;
    const at = now();
    if (at - (lastViewAt.get(key) ?? 0) < ACTIVITY_VIEW_THROTTLE_MS) return;
    lastViewAt.set(key, at);
    record(input);
  };

  return { record, recordView, flush, pendingCount: () => queue.length };
}

const recorder = createActivityRecorder();

export function recordActivity(input: ActivityEventInput): void {
  recorder.record(input);
}

export function recordActivityView(input: ActivityEventInput): void {
  recorder.recordView(input);
}

export function flushActivity(): Promise<void> {
  return recorder.flush();
}
