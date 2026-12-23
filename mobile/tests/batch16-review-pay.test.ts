import { describe, expect, it } from "vitest";
import {
  CONTRIBUTION_PENDING_NOTE,
  contributionFee,
  contributionPayPath,
  contributionReview,
  iapUnavailableCopy,
  parsePaymentSheetSession,
  subscriptionReview,
} from "../src/payments/review";

// Batch 16 (Derrick Dec 22): Review & pay for both flows — order summary,
// fee line, total due, big pay button; Apple sheet for IAP, Stripe
// Payment Sheet for contributions with hosted-checkout fallback.

describe("Batch 16 · contribution review math", () => {
  it("fee is 2.9% + $0.30 and total is contribution + fee", () => {
    expect(contributionFee(20)).toBe(0.88);
    expect(contributionFee(100)).toBe(3.2);
    expect(contributionFee(0)).toBe(0);
    const model = contributionReview({ clubName: "HAvOK", amount: 20, dayLabel: "Fri, Dec 25, 2026" });
    expect(model.lines[0].amount).toBe(20);
    expect(model.fee).toBe(0.88);
    expect(model.total).toBe(20.88);
    expect(model.payLabel).toBe("Pay $20.88");
    expect(model.lines[0].detail).toContain("club receives $20.00");
    expect(model.secureLine).toContain("Processed securely by Stripe");
  });

  it("note says pending until the ledger confirms, never client-confirmed", () => {
    const model = contributionReview({ clubName: "HAvOK", amount: 30, dayLabel: "Fri, Dec 25, 2026" });
    expect(model.note).toContain("pending");
    expect(model.note).toContain("Club Ledger");
    expect(CONTRIBUTION_PENDING_NOTE).toContain("pending until Stripe confirms");
  });
});

describe("Batch 16 · subscription review", () => {
  it("shows Apple terms and no fake total", () => {
    const model = subscriptionReview({ productTitle: "Elite", displayPrice: "$5.00", trialLabel: "1 month free" });
    expect(model.payLabel).toBe("Start with Apple");
    expect(model.note).toContain("Apple ID subscription settings");
    expect(model.secureLine).toContain("Processed securely by Apple");
    const paid = subscriptionReview({ productTitle: "Elite", displayPrice: "$5.00" });
    expect(paid.payLabel).toBe("Pay $5.00 with Apple");
  });

  it("unavailable IAP state is honest, never fake success", () => {
    expect(iapUnavailableCopy({ nativeAvailable: false, billingError: false })).toContain("Update CoShares");
    expect(iapUnavailableCopy({ nativeAvailable: true, billingError: true })).toContain("not available");
    expect(
      iapUnavailableCopy({ nativeAvailable: true, billingError: false, serverReason: "Products pending." }),
    ).toBe("Products pending.");
  });
});

describe("Batch 16 · payment sheet fallback", () => {
  it("sheet only when native module, key, and endpoint all present", () => {
    expect(
      contributionPayPath({ nativeStripeAvailable: true, publishableKey: "pk_live_x", paymentSheetReady: true }),
    ).toBe("payment_sheet");
    expect(
      contributionPayPath({ nativeStripeAvailable: false, publishableKey: "pk_live_x", paymentSheetReady: true }),
    ).toBe("hosted_checkout");
    expect(contributionPayPath({ nativeStripeAvailable: true, publishableKey: "", paymentSheetReady: true })).toBe(
      "hosted_checkout",
    );
    expect(
      contributionPayPath({ nativeStripeAvailable: true, publishableKey: "pk_live_x", paymentSheetReady: false }),
    ).toBe("hosted_checkout");
  });

  it("parses session variants; missing secret means endpoint absent", () => {
    expect(parsePaymentSheetSession(null)).toBeNull();
    expect(parsePaymentSheetSession({ error: "unknown action" })).toBeNull();
    expect(
      parsePaymentSheetSession({
        payment_intent_client_secret: "pi_secret",
        customer_id: "cus_1",
        ephemeral_key: "ek_1",
        publishable_key: "pk_live_x",
      }),
    ).toEqual({
      paymentIntentClientSecret: "pi_secret",
      customerId: "cus_1",
      customerEphemeralKeySecret: "ek_1",
      publishableKey: "pk_live_x",
    });
    expect(parsePaymentSheetSession({ clientSecret: "pi_2" })?.paymentIntentClientSecret).toBe("pi_2");
  });
});
