// Nudge Ledger contract (Base44 Intelligence Ledger, Dec 21, 2026).
// Pure parsing/routing logic so it is fully testable with mocked invokes.
// The ledger is the source of truth: copy, state, and destination always
// come from the record, never from a push payload alone.

export type NudgeAudience = "member" | "mentor";
export type NudgeSeverity = "info" | "action" | "urgent";

export type NudgeItem = {
  nudgeId: string;
  audience: NudgeAudience;
  ruleKey: string;
  severity: NudgeSeverity;
  title: string;
  body: string;
  status: string;
  environmentType?: string;
  environmentId?: string;
  environmentName?: string;
  sentAt?: string;
  destination?: string;
  deepLink?: string;
  isFinancial: boolean;
  evidence?: Record<string, unknown>;
};

export type NudgeBadge = { unread: number; mentorUnread: number };

export type NudgePreferences = {
  inboxEnabled: boolean;
  pushEnabled: boolean;
  emailEnabled: boolean;
  quietHoursEnabled: boolean;
  quietStartHour: number;
  quietEndHour: number;
  timezone: string;
  weeklyLimit: number;
  mutedRuleKeys: string[];
};

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const asString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;
const asCount = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};
const asHour = (value: unknown, fallback: number): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 23 ? Math.floor(n) : fallback;
};

// Defensive parse: one malformed row never blanks the inbox, and a row
// without an id is dropped rather than rendered as a broken card.
export function parseNudgeInbox(payload: unknown): NudgeItem[] {
  const root = asRecord(payload);
  const raw = Array.isArray(root.items)
    ? root.items
    : Array.isArray(payload)
      ? payload
      : [];
  const items: NudgeItem[] = [];
  for (const entry of raw) {
    const row = asRecord(entry);
    const nudgeId = asString(row.nudge_id) ?? asString(row.id);
    if (!nudgeId) continue;
    const env = asRecord(row.environment);
    const severity = asString(row.severity);
    items.push({
      nudgeId,
      audience: row.audience === "mentor" ? "mentor" : "member",
      ruleKey: asString(row.rule_key) ?? "general",
      severity:
        severity === "urgent" || severity === "action" ? severity : "info",
      title: asString(row.title) ?? "CoShares update",
      body: asString(row.body) ?? "",
      status: asString(row.status) ?? "sent",
      environmentType: asString(env.type) ?? asString(row.environment_type),
      environmentId: asString(env.id) ?? asString(row.environment_id),
      environmentName: asString(env.name) ?? asString(row.environment_name),
      sentAt: asString(row.sent_at) ?? asString(row.created_at),
      destination: asString(row.destination),
      deepLink: asString(row.deep_link),
      isFinancial: row.is_financial === true,
      evidence:
        row.evidence && typeof row.evidence === "object"
          ? (row.evidence as Record<string, unknown>)
          : undefined,
    });
  }
  return items;
}

export function parseNudgeBadge(payload: unknown): NudgeBadge {
  const root = asRecord(payload);
  return {
    unread: asCount(root.unread),
    mentorUnread: asCount(root.mentor_unread),
  };
}

// The phone badge is the member's own unread plus mentor check-ins they
// are responsible for. Dashboard and inbox read this same number.
export function totalBadgeCount(badge: NudgeBadge): number {
  return badge.unread + badge.mentorUnread;
}

export function parseNudgePreferences(
  payload: unknown,
  fallback: NudgePreferences,
): NudgePreferences {
  const root = asRecord(payload);
  const prefs = asRecord(root.preferences ?? root);
  const quiet = asRecord(prefs.quiet_hours);
  const muted = Array.isArray(prefs.muted_rule_keys)
    ? prefs.muted_rule_keys.filter(
        (value): value is string => typeof value === "string",
      )
    : Array.isArray(prefs.muted)
      ? prefs.muted.filter(
          (value): value is string => typeof value === "string",
        )
      : fallback.mutedRuleKeys;
  const weekly = Number(prefs.weekly_limit);
  return {
    inboxEnabled:
      typeof prefs.inbox_enabled === "boolean"
        ? prefs.inbox_enabled
        : fallback.inboxEnabled,
    pushEnabled:
      typeof prefs.push_enabled === "boolean"
        ? prefs.push_enabled
        : fallback.pushEnabled,
    emailEnabled:
      typeof prefs.email_enabled === "boolean"
        ? prefs.email_enabled
        : fallback.emailEnabled,
    quietHoursEnabled:
      typeof quiet.enabled === "boolean"
        ? quiet.enabled
        : typeof prefs.quiet_hours_enabled === "boolean"
          ? prefs.quiet_hours_enabled
          : fallback.quietHoursEnabled,
    quietStartHour: asHour(
      quiet.start_hour ?? prefs.quiet_start_hour,
      fallback.quietStartHour,
    ),
    quietEndHour: asHour(
      quiet.end_hour ?? prefs.quiet_end_hour,
      fallback.quietEndHour,
    ),
    timezone: asString(prefs.timezone) ?? fallback.timezone,
    weeklyLimit:
      Number.isFinite(weekly) && weekly >= 0 && weekly <= 21
        ? Math.floor(weekly)
        : fallback.weeklyLimit,
    mutedRuleKeys: muted,
  };
}

export function preferencesPayload(prefs: NudgePreferences) {
  return {
    inbox_enabled: prefs.inboxEnabled,
    push_enabled: prefs.pushEnabled,
    email_enabled: prefs.emailEnabled,
    quiet_hours: {
      enabled: prefs.quietHoursEnabled,
      start_hour: prefs.quietStartHour,
      end_hour: prefs.quietEndHour,
    },
    timezone: prefs.timezone,
    weekly_limit: prefs.weeklyLimit,
    muted_rule_keys: prefs.mutedRuleKeys,
  };
}

// Read-back proof: a save only counts when the ledger returns the same
// values that were sent. Anything else rolls the control back.
export function preferencesMatch(
  sent: NudgePreferences,
  readBack: NudgePreferences,
): boolean {
  return (
    sent.inboxEnabled === readBack.inboxEnabled &&
    sent.pushEnabled === readBack.pushEnabled &&
    sent.emailEnabled === readBack.emailEnabled &&
    sent.quietHoursEnabled === readBack.quietHoursEnabled &&
    sent.quietStartHour === readBack.quietStartHour &&
    sent.quietEndHour === readBack.quietEndHour &&
    sent.weeklyLimit === readBack.weeklyLimit &&
    [...sent.mutedRuleKeys].sort().join(",") ===
      [...readBack.mutedRuleKeys].sort().join(",")
  );
}

const SAFE_ROUTE =
  /^\/(?:\(tabs\)(?:\/social)?|notifications|nudges(?:\/[^/?#]+)?|billing|privacy|solo(?:\/.*)?|environment\/(?:club|circle|community|organization)\/[^/?#]+(?:\/.*)?|social\/[^/?#]+)$/;

export function safeInternalRoute(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return undefined;
  if (/[\s\\]/.test(trimmed)) return undefined;
  return SAFE_ROUTE.test(trimmed) ? trimmed : undefined;
}

// Destination keys the sweep may send, mapped to real app routes. Unknown
// destinations land on the inbox, never on a guessed screen.
export function routeForNudge(item: {
  destination?: string;
  deepLink?: string;
  environmentType?: string;
  environmentId?: string;
  ruleKey?: string;
}): string {
  const direct = safeInternalRoute(item.destination);
  if (direct) return direct;
  const envType = (item.environmentType ?? "").toLowerCase();
  const envId = item.environmentId;
  const destination = (item.destination ?? "").toLowerCase();
  const rule = (item.ruleKey ?? "").toLowerCase();
  const key = `${destination} ${rule}`;
  if (envId && (envType === "circle" || envType === "club")) {
    const base = `/environment/${envType}/${envId}`;
    if (/task/.test(key)) return `${base}/community/tasks`;
    if (/meeting/.test(key)) return `${base}/community/meetings`;
    if (/feed|post|comment|reply/.test(key)) return `${base}/community/feed`;
    if (/contribution/.test(key) && envType === "club")
      return `${base}/contributions`;
    return base;
  }
  if (/brokerage|connect|sync/.test(key)) return "/solo/accounts";
  if (/payment|billing|elite|subscription/.test(key)) return "/billing";
  if (/invite|membership/.test(key)) return "/(tabs)";
  if (/social|article/.test(key)) return "/(tabs)/social";
  if (/privacy|settings|preference/.test(key)) return "/notifications";
  return "/nudges";
}

// Tap semantics, locked: a tap stamps acted + seen and deep-links.
// It NEVER resolves — the sweep resolves when the fixing action lands
// in the Activity Ledger. Tapping is not fixing.
export function tapStampActions(): readonly ["acted", "seen"] {
  return ["acted", "seen"] as const;
}

export function nudgeIdFromPushData(data: unknown): string | undefined {
  const record = asRecord(data);
  return asString(record.nudge_id) ?? asString(record.nudgeId);
}

export function routeFromPushData(data: unknown): string {
  const record = asRecord(data);
  const nudgeId = nudgeIdFromPushData(data);
  // Prefer the ledger-backed handler so state is fetched and stamped.
  if (nudgeId) return `/nudges/${encodeURIComponent(nudgeId)}`;
  return (
    safeInternalRoute(record.route) ??
    routeForNudge({
      destination: asString(record.destination),
      deepLink: asString(record.deep_link),
      ruleKey: asString(record.category) ?? asString(record.type),
    })
  );
}
