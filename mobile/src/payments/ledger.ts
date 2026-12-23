// Batch 22 revision (Derrick, Dec 23): mobile already has read/write
// ledger access — no Base44 changes. Every Apple purchase, whatever the
// product, is recorded through the existing mobileManageBilling
// verifyAppleTransaction write path Elite already uses: the app sends the
// signed Apple transaction plus which product/context it belongs to, the
// ledger records it idempotently on the Apple transaction id, and
// entitlement comes from the ledger read-back. The client records the
// transaction; it never confirms money or grants access locally.

export type LedgerProduct =
  | "elite"
  | "premium-circle"
  | "premium-club"
  | "credits-150"
  | "credits-350"
  | "credits-800";

// Canonical App Store Connect ids (copy sheet, Dec 22). The server list
// (storeKit.productIds) is merged with these, and classification below is
// by suffix so a registered id with a different prefix still routes right.
export const STOREKIT_PRODUCT_IDS: Record<LedgerProduct, string> = {
  elite: "com.coshares.mobile.elite.monthly",
  "premium-circle": "com.coshares.mobile.premiumcircle.monthly",
  "premium-club": "com.coshares.mobile.premiumclub.monthly",
  "credits-150": "com.coshares.mobile.credits.150",
  "credits-350": "com.coshares.mobile.credits.350",
  "credits-800": "com.coshares.mobile.credits.800",
};

export function classifyStoreProductId(productId: string): LedgerProduct | null {
  const id = productId.toLowerCase();
  if (id.includes("premiumcircle") || id.includes("premium-circle") || id.includes("premium_circle")) return "premium-circle";
  if (id.includes("premiumclub") || id.includes("premium-club") || id.includes("premium_club") || id.includes("clubpremium")) return "premium-club";
  const credits = id.match(/credits?[._-]?(\d+)/);
  if (credits && ["150", "350", "800"].includes(credits[1])) return `credits-${credits[1]}` as LedgerProduct;
  if (id.includes("elite")) return "elite";
  return null;
}

export const isCreditPack = (product: LedgerProduct | null): boolean =>
  product === "credits-150" || product === "credits-350" || product === "credits-800";

export const packCredits = (product: LedgerProduct | null): number | null =>
  isCreditPack(product) ? Number(String(product).split("-")[1]) : null;

// Subscriptions fetch as "subs", credit packs are consumables ("in-app").
export const storeProductType = (product: LedgerProduct | null): "subs" | "in-app" =>
  isCreditPack(product) ? "in-app" : "subs";

export type LedgerTransactionContext = {
  product: LedgerProduct | null;
  contextId?: string | null;
  creditContext?: string | null;
};

// The exact extra fields sent with the signed transaction so the existing
// ledger write credits the right record: group subscription for that
// Circle/Club, credits to that context's balance, Elite to the member.
// idempotencyKey is the Apple transaction id — replaying the same
// transaction (restore, retry, relaunch) records nothing twice.
export function ledgerTransactionFields(
  transactionId: string,
  context: LedgerTransactionContext,
): Record<string, unknown> {
  const product = context.product;
  const creditContext = (context.creditContext || "Solo").toLowerCase();
  return {
    // Purchases go where purchases are tracked (Derrick, Dec 23) — never
    // the Club contribution records, which stay Stripe/manual only.
    recordType: "purchase",
    product,
    contextId: context.contextId ?? null,
    circleId: product === "premium-circle" ? context.contextId ?? null : null,
    clubId: product === "premium-club" ? context.contextId ?? null : null,
    creditContext: isCreditPack(product) ? creditContext : null,
    credits: packCredits(product),
    idempotencyKey: `apple:${transactionId}`,
  };
}

// Pay is enabled when Apple actually returns the product and the account
// token that binds the purchase to this member is present. No server
// canPurchase gate: the ledger write path is already built.
export function payEnabled(input: {
  productPresent: boolean;
  appAccountToken?: string | null;
  groupProduct?: boolean;
  contextId?: string | null;
}): boolean {
  if (!input.productPresent || !input.appAccountToken) return false;
  if (input.groupProduct && !input.contextId) return false;
  return true;
}

export const GROUP_CONTEXT_REASON =
  "Open this upgrade from your Circle or Club so the purchase credits the right group. Nothing is charged today.";
