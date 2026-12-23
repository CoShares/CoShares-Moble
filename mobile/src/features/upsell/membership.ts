// Batch 22: Elite truth comes from the billing ledger first. The Solo
// overview tier can be stale (Derrick, Dec 23: Elite in the ledger, Free
// on screen), so it is only a fallback when billing has not answered.
export type SubscriptionLike = {
  tier?: string | null;
  status?: string | null;
  sponsored?: boolean | null;
  provider?: string | null;
} | null | undefined;

const ACTIVE = /^(active|trial|trialing|current|paid|in_trial|grace|past_due)$/i;

export function isEliteSubscription(sub: SubscriptionLike): boolean {
  if (!sub) return false;
  const tier = String(sub.tier ?? "").toLowerCase();
  const status = String(sub.status ?? "").trim();
  const eliteTier = tier.includes("elite") || sub.sponsored === true || sub.provider === "sponsored";
  if (!eliteTier) return false;
  // Batch 24: Tier + Status are the only columns that matter. Tier=elite
  // is Elite unless Status says it ended; empty Status never demotes.
  if (!status) return true;
  if (/cancel|expired|inactive|ended|revoked|deleted/i.test(status)) return false;
  return true; // any non-ended Status with Tier=elite
}

export function resolveElite(input: {
  solo?: SubscriptionLike;
  billing?: SubscriptionLike;
  overview?: SubscriptionLike;
  brokerageEligible?: boolean | null;
}): boolean {
  // Batch 24: mobileGetSoloData subscription = Solo ledger Tier/Status,
  // the source of truth. It outranks billing/overview DTOs.
  if (isEliteSubscription(input.solo)) return true;
  if (isEliteSubscription(input.billing)) return true;
  if (input.brokerageEligible === true) return true;
  // Billing answered and says not Elite: trust the ledger over a stale
  // overview, unless the overview itself shows an active Elite grant the
  // billing payload has not caught up with (sponsored access).
  if (input.billing && input.overview?.sponsored !== true) return false;
  return isEliteSubscription(input.overview);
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

// Batch 23: one simple workflow. Status comes from the solo/billing ledger
// read; if neither read answered, status is UNKNOWN — never rendered as
// Free Member (Derrick Dec 23 screenshot: both reads failed, screen showed
// Free + Upgrade, which was a hardcoded default, not his ledger status).
export type SoloMembershipState = "elite" | "free" | "unknown";
export function resolveSoloMembership(input: {
  solo?: SubscriptionLike;
  billing?: SubscriptionLike;
  overview?: SubscriptionLike;
  billingAnswered?: boolean;
  overviewAnswered?: boolean;
}): { state: SoloMembershipState; source: "solo" | "billing" | "overview" | "none" } {
  if (isEliteSubscription(input.solo)) return { state: "elite", source: "solo" };
  if (isEliteSubscription(input.billing)) return { state: "elite", source: "billing" };
  if (isEliteSubscription(input.overview)) return { state: "elite", source: "overview" };
  // Batch 24: a payload that parsed but carried no Tier/Status did not
  // answer the status question — unknown, never Free.
  const answered=(sub:SubscriptionLike)=>Boolean(String(sub?.tier??"").trim()||String(sub?.status??"").trim());
  if (answered(input.solo)) return { state: "free", source: "solo" };
  if (answered(input.billing)) return { state: "free", source: "billing" };
  if (answered(input.overview)) return { state: "free", source: "overview" };
  return { state: "unknown", source: "none" };
}
