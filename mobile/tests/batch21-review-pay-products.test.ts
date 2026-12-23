import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { creditPackReview, eliteReview, premiumCircleReview, premiumClubReview } from "../src/payments/review";
import { premiumClubOffer } from "../src/features/upsell/catalog";

const read = (path: string) => readFileSync(path, "utf8");

// Batch 21 (Derrick Dec 23): Review & pay for every product, rendered from
// catalog copy for App Store Connect screenshots before products go live.
describe("Batch 21 · Review & pay per product", () => {
  it("Elite trial: $0.00 today, then $5/mo, same product screen", () => {
    const model = eliteReview(true);
    expect(model.total).toBe(0);
    expect(model.lines[0].detail).toContain("1 month free, then $5.00 / month");
    expect(model.lines[0].detail).toContain("pay nothing");
    const paid = eliteReview(false);
    expect(paid.total).toBe(5);
    expect(paid.lines[0].detail).not.toContain("free");
  });

  it("Premium Circle and Premium Club both $25/mo (Derrick, Dec 23)", () => {
    expect(premiumCircleReview().total).toBe(25);
    const club = premiumClubReview();
    expect(club.total).toBe(25);
    expect(club.lines[0].label).toBe("Premium Club");
    expect(club.lines[0].detail).toContain("$25.00 / month");
    expect(club.payLabel).toBe("Pay $25.00 with Apple");
    expect(premiumClubOffer().priceLabel).toBe("$25/month");
  });

  it("credit packs $5/150 $10/350 $20/800", () => {
    expect(creditPackReview({ price: 5, credits: 150 }).total).toBe(5);
    expect(creditPackReview({ price: 10, credits: 350 }).lines[0].label).toContain("350");
    expect(creditPackReview({ price: 20, credits: 800 }).payLabel).toBe("Pay $20.00 with Apple");
  });

  it("Billing renders every product screen, pay honest-disabled pre-StoreKit", () => {
    const billing = read("app/billing.tsx");
    for (const fn of ["eliteReview(", "premiumCircleReview()", "premiumClubReview()", "creditPackReview(pack)"]) {
      expect(billing).toContain(fn);
    }
    expect(billing).toContain("PRODUCT_UNAVAILABLE_REASON");
  });

  it("Premium Club, never Club Premium, user-facing", () => {
    expect(premiumClubOffer().eyebrow).toBe("PREMIUM CLUB");
    for (const path of ["src/features/upsell/catalog.ts", "app/billing.tsx", "app/environment/club/[environmentId]/accounts.tsx"]) {
      expect(read(path)).not.toContain("Club Premium");
    }
  });
});
