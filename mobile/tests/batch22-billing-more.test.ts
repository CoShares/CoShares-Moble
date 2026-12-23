// Batch 22 (Derrick Dec 23 screenshots): billing truth, direct Review &
// pay everywhere, Circle-layout More tabs, Coach credit packs in all
// three environments. Source assertions + pure resolver logic; no live
// Base44 calls.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { resolveElite, creditPackRoute, reviewPayRoute } from "../src/features/upsell/membership";
import { eliteOffer, premiumCircleOffer, premiumClubOffer } from "../src/features/upsell/catalog";
import { creditPackReview } from "../src/payments/review";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url).pathname, "utf8");

describe("Batch 22 billing and More", () => {
  it("Elite comes from the billing ledger over a stale Free overview", () => {
    expect(resolveElite({
      billing: { tier: "elite", status: "active", provider: "stripe", sponsored: false },
      overview: { tier: "free", status: "active" },
    })).toBe(true);
    expect(resolveElite({
      billing: { tier: "free", status: "active", provider: "none", sponsored: false },
      overview: { tier: "elite", status: "active" },
    })).toBe(false);
    expect(resolveElite({ overview: { tier: "elite", status: "trialing" } })).toBe(true);
    expect(resolveElite({ billing: { tier: "free", status: "active", sponsored: true } })).toBe(true);
    expect(resolveElite({ brokerageEligible: true })).toBe(true);
    expect(resolveElite({})).toBe(false);
  });

  it("every pay button routes to that product's Review & pay screen", () => {
    expect(eliteOffer().route).toBe("/billing?product=elite");
    expect(premiumCircleOffer({ isAdmin: true, circleId: "c1" }).route).toBe("/billing?product=premium-circle&contextId=c1");
    expect(premiumClubOffer().route).toBe("/billing?product=premium-club");
    expect(premiumClubOffer().ctaLabel).toBe("Upgrade this Club");
    expect(creditPackRoute(350, "Circle")).toBe("/billing?product=credits-350&context=Circle");
    expect(reviewPayRoute("premium-club")).toBe("/billing?product=premium-club");
    const billing = read("app/billing.tsx");
    expect(billing).toContain("REVIEW & PAY");
    expect(billing).toContain("Elite is active");
    expect(billing).toContain("resolveElite");
  });

  it("Solo billing detail: no error banner over verified data, Elite from ledger", () => {
    const detail = read("app/solo/[detail].tsx");
    expect(detail).toContain("billingStatus");
    expect(detail).toContain("showErrorBanner(overview)&&showErrorBanner(billingStatus)");
    expect(detail).toContain('router.push("/billing?product=elite" as never)');
  });

  it("Solo More: Circle card layout, only Portfolio and Billing", () => {
    const more = read("app/solo/more.tsx");
    expect(more).toContain("SettingsGridCard");
    expect(more).toContain('title="Portfolio"');
    expect(more).toContain('title="Billing"');
    expect(more).toContain('router.push("/solo/accounts"');
    expect(more).not.toContain("Portfolio settings");
    expect(more).not.toContain("CompactRow");
  });

  it("Accounts: Elite connect flow, non-Elite grayed to Review & pay, statement note", () => {
    const accounts = read("app/solo/accounts.tsx");
    expect(accounts).toContain("Statement uploads must be performed on the web platform.");
    expect(accounts).toContain('grayed={gate==="paywall"}');
    expect(accounts).toContain('router.push("/billing?product=elite" as never)');
    expect(accounts).toContain("resolveElite");
  });

  it("Circle upgrade stays in-app; Circle admin has notification controls", () => {
    const circle = read("src/components/circle/CircleWorkspace.tsx");
    expect(circle).not.toContain('onPress={()=>void open("payments")} dismissible={false}');
    expect(circle).not.toContain("Upgrades complete on the CoShares web platform");
    expect(circle).toContain('<AdminNotificationControls scope="Circle"/>');
  });

  it("Club More: card layout, billing/brokerage/admin cards, no rename", () => {
    const club = read("src/components/club/ClubWorkspace.tsx");
    expect(club).toContain('title="Billing"');
    expect(club).toContain('title="Brokerage connections"');
    expect(club).toContain('title="Club admin settings"');
    expect(club).toContain("premiumClubOffer({clubId:id})");
    expect(club).not.toContain("updateClubProfile");
    expect(club).not.toContain("Save display name");
    expect(club).toContain("Verification is completed on the web platform");
    expect(club).toContain('<AdminNotificationControls scope="Club"/>');
    expect(club).toContain("Statement uploads must be performed on the web platform.");
  });

  it("Coach credit packs in all three environments, direct to Review & pay", () => {
    expect(read("app/solo/coach.tsx")).toContain('<CreditPacks context="Solo"/>');
    expect(read("src/components/circle/CircleCoach.tsx")).toContain('<CreditPacks context="Circle"/>');
    expect(read("src/components/club/ClubCoach.tsx")).toContain('<CreditPacks context="Club"/>');
    const packs = read("src/components/payments/CreditPacks.tsx");
    expect(packs).toContain("creditPackRoute(pack.credits, context)");
    expect(packs).not.toContain("See in billing");
    expect(creditPackReview({ price: 10, credits: 350 }, "Club").lines[0].detail).toContain("Club balance");
  });

  it("notification controls save only on ledger read-back", () => {
    const cards = read("src/components/settings/SettingsCards.tsx");
    expect(cards).toContain("nudgeApi.savePreferences");
    expect(cards).toContain("result.saved");
    expect(cards).toContain("nothing changed");
  });

  it("payments record in the ledger through the existing write path, no Base44 prompt", async () => {
    const { classifyStoreProductId, ledgerTransactionFields, payEnabled, storeProductType } = await import("../src/payments/ledger");
    expect(classifyStoreProductId("com.coshares.mobile.premiumcircle.monthly")).toBe("premium-circle");
    expect(classifyStoreProductId("com.coshares.mobile.premiumclub.monthly")).toBe("premium-club");
    expect(classifyStoreProductId("com.coshares.mobile.credits.350")).toBe("credits-350");
    expect(classifyStoreProductId("com.coshares.mobile.elite.monthly")).toBe("elite");
    expect(storeProductType("credits-350")).toBe("in-app");
    expect(ledgerTransactionFields("txn-1", { product: "premium-club", contextId: "club-9" })).toMatchObject({ product: "premium-club", clubId: "club-9", circleId: null, idempotencyKey: "apple:txn-1" });
    expect(ledgerTransactionFields("txn-2", { product: "credits-150", creditContext: "Circle" })).toMatchObject({ creditContext: "circle", credits: 150, idempotencyKey: "apple:txn-2" });
    expect(payEnabled({ productPresent: true, appAccountToken: "tok" })).toBe(true);
    expect(payEnabled({ productPresent: true, appAccountToken: "tok", groupProduct: true })).toBe(false);
    expect(payEnabled({ productPresent: false, appAccountToken: "tok" })).toBe(false);
    const billing = read("app/billing.tsx"), api = read("src/adapters/base44/api.ts");
    expect(billing).toContain("verifyAppleTransaction(input)");
    expect(billing).toContain("ledgerTransactionFields");
    expect(billing).not.toContain("canPurchase");
    expect(api).toContain('action:"verifyAppleTransaction"');
    expect(api).toContain("idempotencyKey:input.idempotencyKey");
    expect(ledgerTransactionFields("txn-3", { product: "elite" })).toMatchObject({ recordType: "purchase" });
    // Contributions and purchases never cross records.
    expect(billing).not.toContain("stripeContribution");
    const contributions = read("app/environment/club/[environmentId]/contributions/[view].tsx");
    expect(contributions).not.toContain("verifyAppleTransaction");
  });
});
