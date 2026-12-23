// Batch 16 (Derrick Dec 22): one clean Review & pay screen for both money
// flows, modeled on his fraternity dues screenshots — order summary card,
// line items, service fee line, total due, note card, big pay button.
// Pure logic lives here so totals, fee math, and fallback decisions are
// test-covered without rendering.

export type ReviewLine = { label: string; detail?: string; amount: number };
export type ReviewModel = {
  title: string;
  badge?: string;
  lines: ReviewLine[];
  feeLabel?: string;
  fee?: number;
  total: number;
  totalLabel: string;
  note: string;
  payLabel: string;
  secureLine: string;
};

export const roundMoney = (value: number) => Math.round(value * 100) / 100;

// Same fee the Club sheet already shows: 2.9% + $0.30, club receives the
// full contribution, member covers processing (web parity).
export function contributionFee(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return roundMoney(amount * 0.029 + 0.3);
}

export function money(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function contributionReview(input: {
  clubName: string;
  amount: number;
  dayLabel: string;
}): ReviewModel {
  const fee = contributionFee(input.amount);
  const total = roundMoney(input.amount + fee);
  return {
    title: "Order summary",
    badge: input.dayLabel,
    lines: [
      {
        label: `${input.clubName} contribution`,
        detail: `For ${input.dayLabel} · club receives ${money(input.amount)}`,
        amount: input.amount,
      },
    ],
    feeLabel: "Service fee",
    fee,
    total,
    totalLabel: "Total due",
    note: `Your contribution posts to the ${input.clubName} Club Ledger for ${input.dayLabel} once Stripe confirms payment. Until then it shows as pending — CoShares never marks it confirmed from the app.`,
    payLabel: `Pay ${money(total)}`,
    secureLine: "Processed securely by Stripe. Your card details never touch our servers.",
  };
}

export function subscriptionReview(input: {
  productTitle: string;
  displayPrice: string;
  trialLabel?: string | null;
  amount?: number;
  detail?: string;
  badge?: string;
}): ReviewModel {
  return {
    title: "Order summary",
    badge: input.badge ?? "Monthly",
    lines: [
      {
        label: input.productTitle,
        detail: input.detail ?? (input.trialLabel
          ? `${input.trialLabel}, then ${input.displayPrice} / month`
          : `${input.displayPrice} / month`),
        amount: input.amount ?? Number.NaN,
      },
    ],
    total: input.trialLabel ? 0 : (input.amount ?? Number.NaN),
    totalLabel: "Total due today",
    note: "Payment is charged to your Apple ID at confirmation. The subscription renews monthly until cancelled — cancel anytime in your Apple ID subscription settings at least 24 hours before renewal.",
    payLabel: input.trialLabel ? "Start with Apple" : `Pay ${input.displayPrice} with Apple`,
    secureLine: "Processed securely by Apple. CoShares never sees your card details.",
  };
}


// Batch 21 (Derrick Dec 23): Review & pay for EVERY product, rendered from
// catalog copy so each screen exists for App Store Connect review
// screenshots before StoreKit products go live. Pay stays disabled with an
// honest reason until the product is confirmed — never a fake purchase.
export function eliteReview(trialEligible: boolean): ReviewModel {
  return subscriptionReview({
    productTitle: "CoShares Elite",
    displayPrice: "$5.00",
    amount: 5,
    trialLabel: trialEligible ? "1 month free" : null,
    detail: trialEligible
      ? "1 month free, then $5.00 / month. Cancel anytime before the trial ends and you pay nothing."
      : "$5.00 / month",
  });
}

export function premiumCircleReview(): ReviewModel {
  return subscriptionReview({
    productTitle: "Premium Circle",
    displayPrice: "$25.00",
    amount: 25,
    detail: "$25.00 / month · up to 40 members",
  });
}

// Premium Club and Premium Circle are both $25 (Derrick, Dec 23).
export function premiumClubReview(): ReviewModel {
  return subscriptionReview({
    productTitle: "Premium Club",
    displayPrice: "$25.00",
    amount: 25,
    detail: "$25.00 / month · Advanced Club reports, brokerage connection, and AI Coach for your Club",
  });
}

export function creditPackReview(pack: { price: number; credits: number }, context?: string): ReviewModel {
  return {
    title: "Order summary",
    badge: "One-time",
    lines: [{ label: `${pack.credits} AI Coach credits`, detail: context ? `Added to your ${context} balance after Apple confirms payment` : "Added to your balance after Apple confirms payment", amount: pack.price }],
    total: pack.price,
    totalLabel: "Total due today",
    note: "Payment is charged to your Apple ID at confirmation. Credits are added once CoShares verifies the purchase — never from the app alone.",
    payLabel: `Pay ${money(pack.price)} with Apple`,
    secureLine: "Processed securely by Apple. CoShares never sees your card details.",
  };
}

export const PRODUCT_UNAVAILABLE_REASON =
  "Available in the app once Apple confirms this product. Nothing is charged today.";

// Which sheet opens behind the big pay button for a Club contribution.
// The native Stripe Payment Sheet needs all three: the native module in
// the installed build, a publishable key in app config, and a Base44
// PaymentIntent endpoint answer. Anything missing falls back to the
// hosted Stripe checkout that already works today — nothing breaks.
export type ContributionPayPath = "payment_sheet" | "hosted_checkout";
export function contributionPayPath(input: {
  nativeStripeAvailable: boolean;
  publishableKey?: string | null;
  paymentSheetReady: boolean;
}): ContributionPayPath {
  return input.nativeStripeAvailable && Boolean(input.publishableKey?.trim()) && input.paymentSheetReady
    ? "payment_sheet"
    : "hosted_checkout";
}

export type PaymentSheetSession = {
  paymentIntentClientSecret: string;
  customerId?: string | null;
  customerEphemeralKeySecret?: string | null;
  publishableKey?: string | null;
};

// Parse the Base44 payment-sheet answer defensively; a missing client
// secret means the endpoint is not built yet and the caller falls back.
export function parsePaymentSheetSession(value: unknown): PaymentSheetSession | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const secret =
    v.paymentIntentClientSecret ?? v.payment_intent_client_secret ?? v.clientSecret ?? v.client_secret;
  if (typeof secret !== "string" || !secret.trim()) return null;
  const str = (x: unknown) => (typeof x === "string" && x.trim() ? x : null);
  return {
    paymentIntentClientSecret: secret,
    customerId: str(v.customerId ?? v.customer_id),
    customerEphemeralKeySecret: str(
      v.customerEphemeralKeySecret ?? v.customer_ephemeral_key_secret ?? v.ephemeralKey ?? v.ephemeral_key,
    ),
    publishableKey: str(v.publishableKey ?? v.publishable_key),
  };
}

// After the sheet or hosted checkout finishes, the contribution is
// PENDING until the ledger confirms — never client-confirmed.
export const CONTRIBUTION_PENDING_NOTE =
  "Payment submitted. Your contribution shows as pending until Stripe confirms it in the Club Ledger, then it is confirmed automatically.";

// Honest IAP state when App Store products are not live yet.
export function iapUnavailableCopy(input: {
  nativeAvailable: boolean;
  billingError: boolean;
  serverReason?: string | null;
}): string {
  if (!input.nativeAvailable) return "Update CoShares from the App Store to subscribe with Apple.";
  if (input.billingError)
    return "Apple subscriptions are not available for this account yet. Your current access is unchanged.";
  return input.serverReason || "No verified App Store subscription is currently available for this account.";
}
