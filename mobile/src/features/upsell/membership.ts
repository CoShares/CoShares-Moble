// Batch 25 (Derrick, Dec 23): membership truth. The dedicated Solo
// subscription read (mobileGetSoloData subscription = Solo ledger
// Tier/Status) is authoritative whenever it answers. Billing/overview are
// fallback only when Solo errors or carries no Tier/Status — older data
// must never override a Free or ended Solo answer. Status labels are
// exact: a trial is Trial, expired/unpaid/incomplete are never shown as
// Free or as Elite-active. Unknown is never Free.
export type SubscriptionLike = {
  tier?: string | null;
  status?: string | null;
  sponsored?: boolean | null;
  provider?: string | null;
} | null | undefined;

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");

const ACCESS = new Set(["active", "trial", "trialing", "in_trial", "current", "paid", "grace"]);
const ATTENTION = new Set(["past_due", "unpaid", "incomplete"]);
const ENDED = new Set([
  "expired", "canceled", "cancelled", "inactive", "ended", "revoked",
  "deleted", "incomplete_expired", "paused",
]);

export type SoloMembershipState = "elite" | "free" | "attention" | "ended" | "unknown";

const STATUS_LABEL: Record<string, string> = {
  active: "Active", current: "Active", paid: "Active", grace: "Grace period",
  trial: "Trial", trialing: "Trial", in_trial: "Trial",
  past_due: "Past due", unpaid: "Unpaid", incomplete: "Incomplete",
  incomplete_expired: "Incomplete — expired", expired: "Expired",
  canceled: "Canceled", cancelled: "Canceled", inactive: "Inactive",
  ended: "Ended", revoked: "Revoked", deleted: "Ended", paused: "Paused",
  free: "Free",
};

export function statusLabel(status: string | null | undefined): string {
  const s = norm(status);
  if (!s) return "";
  return STATUS_LABEL[s] ?? s.replace(/_/g, " ").replace(/^\w/, c => c.toUpperCase());
}

function tierKind(sub: SubscriptionLike): "elite" | "free" | "none" {
  if (!sub) return "none";
  const tier = norm(sub.tier);
  if (tier.includes("elite") || sub.sponsored === true || norm(sub.provider) === "sponsored") return "elite";
  if (tier) return "free";
  return "none";
}

export function subscriptionAnswered(sub: SubscriptionLike): boolean {
  return Boolean(norm(sub?.tier) || norm(sub?.status) || sub?.sponsored === true);
}

// Elite access right now: Elite tier with an access status. Empty Status
// never demotes Tier=elite (Batch 24). Past due / unpaid / incomplete do
// not count as Elite access.
export function isEliteSubscription(sub: SubscriptionLike): boolean {
  if (tierKind(sub) !== "elite") return false;
  const s = norm(sub?.status);
  return !s || ACCESS.has(s);
}

export type MembershipVerdict = {
  state: SoloMembershipState;
  tier: string;
  status: string;
  label: string;
  badge: string;
  title: string;
};

export function membershipVerdict(sub: SubscriptionLike): MembershipVerdict {
  const tier = tierKind(sub);
  const s = norm(sub?.status);
  const label = statusLabel(s);
  if (tier === "elite") {
    if (!s || ACCESS.has(s)) {
      const trial = s === "trial" || s === "trialing" || s === "in_trial";
      return {
        state: "elite", tier: "elite", status: s,
        label: trial ? "Elite · Trial" : label ? `Elite · ${label}` : "Elite",
        badge: trial ? "TRIAL" : "ACTIVE", title: "Elite Member",
      };
    }
    if (ATTENTION.has(s)) {
      return { state: "attention", tier: "elite", status: s, label: `Elite · ${label}`, badge: label.toUpperCase(), title: "Elite Member" };
    }
    if (ENDED.has(s)) {
      return { state: "ended", tier: "elite", status: s, label: `Elite · ${label}`, badge: label.toUpperCase(), title: "Elite membership ended" };
    }
    return {
      state: "unknown", tier: "elite", status: s,
      label: label ? `Elite · ${label}` : "Status unavailable",
      badge: "CHECK", title: "Membership status unavailable",
    };
  }
  if (tier === "free") {
    if (ATTENTION.has(s) || ENDED.has(s)) {
      return {
        state: ENDED.has(s) ? "ended" : "attention", tier: "free", status: s,
        label: `Free · ${label}`, badge: label.toUpperCase(), title: "Free Member",
      };
    }
    return { state: "free", tier: "free", status: s, label: "Free", badge: "FREE", title: "Free Member" };
  }
  return { state: "unknown", tier: "", status: s, label: "Status unavailable", badge: "RETRY", title: "Membership status unavailable" };
}

export function resolveSoloMembership(input: {
  solo?: SubscriptionLike;
  billing?: SubscriptionLike;
  overview?: SubscriptionLike;
  billingAnswered?: boolean;
  overviewAnswered?: boolean;
}): MembershipVerdict & { source: "solo" | "billing" | "overview" | "none" } {
  if (subscriptionAnswered(input.solo)) return { ...membershipVerdict(input.solo), source: "solo" };
  if (subscriptionAnswered(input.billing)) return { ...membershipVerdict(input.billing), source: "billing" };
  if (subscriptionAnswered(input.overview)) return { ...membershipVerdict(input.overview), source: "overview" };
  return { ...membershipVerdict(null), source: "none" };
}

export function resolveElite(input: {
  solo?: SubscriptionLike;
  billing?: SubscriptionLike;
  overview?: SubscriptionLike;
  brokerageEligible?: boolean | null;
}): boolean {
  if (subscriptionAnswered(input.solo)) return isEliteSubscription(input.solo);
  if (subscriptionAnswered(input.billing)) return isEliteSubscription(input.billing);
  if (subscriptionAnswered(input.overview)) return isEliteSubscription(input.overview);
  return input.brokerageEligible === true;
}

export type ReviewProductId =
  | "elite"
  | "premium-circle"
  | "premium-club"
  | "credits-150"
  | "credits-350"
  | "credits-800";

export function reviewPayRoute(product: ReviewProductId, context?: string): string {
  const base = `/billing?product=${product}`;
  return context ? `${base}&context=${encodeURIComponent(context)}` : base;
}

export function creditPackRoute(credits: number, context?: string): string {
  return reviewPayRoute(`credits-${credits}` as ReviewProductId, context);
}

// Batch 26 (Derrick Dec 23 screenshot): banner "(This record is no longer
// available.)" = mobile's own 404/NOT_FOUND mapping on the Solo
// subscription invoke. The pasted mobileGetSoloData handler returns 404
// only when resolveSoloOwner finds no SoloProfile for the session (or the
// deployed function route itself 404s); mobile sends no soloProfileId, so
// no stale id is involved. Fallback: read the member's own SoloProfile
// record directly by the known Solo id (web parity — web reads the entity
// directly), Tier/Status columns only. Primary answer always wins when it
// carries Tier/Status; direct read only on primary error/empty; if both
// fail the primary error (now carrying the server message) surfaces.
export async function resolveSoloSubscriptionRead<T extends { subscription?: SubscriptionLike }>(
  primary: () => Promise<T>,
  direct: () => Promise<T>,
): Promise<T> {
  let primaryError: unknown, primaryResult: T | undefined;
  try {
    primaryResult = await primary();
    if (subscriptionAnswered(primaryResult?.subscription)) return primaryResult;
  } catch (error) { primaryError = error; }
  try {
    const result = await direct();
    if (subscriptionAnswered(result?.subscription)) return result;
  } catch { /* fall through to primary error */ }
  if (primaryError) throw primaryError;
  return primaryResult as T;
}
