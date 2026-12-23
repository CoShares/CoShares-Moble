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
  // A sponsored grant with no status is still Elite access.
  if (!status) return sub.sponsored === true;
  return ACTIVE.test(status) || /active|trial/i.test(status);
}

export function resolveElite(input: {
  billing?: SubscriptionLike;
  overview?: SubscriptionLike;
  brokerageEligible?: boolean | null;
}): boolean {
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
