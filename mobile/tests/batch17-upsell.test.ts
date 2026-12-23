import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  aiCreditsOffer,
  clubPremiumOffer,
  connectGate,
  eliteOffer,
  ENVIRONMENT_EXPLAINERS,
  premiumCircleOffer,
} from "../src/features/upsell/catalog";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url).pathname, "utf8");

describe("Batch 17 general upsell", () => {
  it("Elite connect gate: non-Elite sees paywall, Elite passes, unknown never opens picker", () => {
    expect(connectGate(false)).toBe("paywall");
    expect(connectGate(true)).toBe("open");
    expect(connectGate(undefined)).toBe("checking");
    expect(connectGate(null)).toBe("checking");
    const accounts = read("app/solo/accounts.tsx");
    expect(accounts).toContain("resolveElite");expect(accounts).toContain("connectGate(elite?true");
    expect(accounts).toContain('eliteOffer({context:"connect"})');
  });

  it("Elite offer: recorded price, trial only when payload confirms eligibility", () => {
    expect(eliteOffer().priceLabel).toBe("1 month free, then $5/month");
    expect(eliteOffer().copy).toContain("Start with 1 month free");
    expect(eliteOffer({ trialEligible: false }).priceLabel).toBe("$5/month");
    expect(eliteOffer({ trialEligible: false }).copy).not.toContain("free");
    expect(eliteOffer().route).toBe("/billing?product=elite");
  });

  it("Premium Circle teaser: admin upgrade path, member ask-admin copy, recorded price", () => {
    const admin = premiumCircleOffer({ isAdmin: true, circleId: "c1" });
    expect(admin.ctaLabel).toBe("Upgrade this Circle");
    expect(admin.route).toContain("/billing?product=premium-circle");
    expect(admin.priceLabel).toContain("$25/month");
    expect(admin.benefits.join(" ")).toMatch(/comparison/i);
    const member = premiumCircleOffer({ isAdmin: false, circleId: "c1" });
    expect(member.copy).toContain("Ask your Circle admin");
    const workspace = read("src/components/circle/CircleWorkspace.tsx");
    expect(workspace).toContain("premiumCircleOffer({isAdmin,circleId:id})");
    expect(workspace).not.toContain("verified StoreKit purchase service");
  });

  it("Premium Club: benefits shown, $25/month (settled Dec 23, same as Premium Circle)", () => {
    const offer = clubPremiumOffer();
    expect(offer.priceLabel).toBe("$25/month");
    expect(JSON.stringify(offer)).not.toMatch(/\$20/);
    expect(read("src/components/club/ClubReportStudio.tsx")).toContain("clubPremiumOffer()");
    expect(read("app/environment/club/[environmentId]/accounts.tsx")).toContain("clubPremiumOffer({clubId:environmentId})");
  });

  it("AI credits: upsell only when low or empty, recorded pack prices", () => {
    expect(aiCreditsOffer(null)).toBeNull();
    expect(aiCreditsOffer(500)).toBeNull();
    expect(aiCreditsOffer(0)?.title).toContain("out of Coach credits");
    expect(aiCreditsOffer(10)?.copy).toContain("10 credits left");
    expect(aiCreditsOffer(0)?.benefits).toEqual(["$5 · 150 credits", "$10 · 350 credits", "$20 · 800 credits"]);
  });

  it("Community and Organization: plain explanation only, no upsell pitch", () => {
    expect(ENVIRONMENT_EXPLAINERS.communities.offer).toBeNull();
    expect(ENVIRONMENT_EXPLAINERS.organizations.offer).toBeNull();
    expect(ENVIRONMENT_EXPLAINERS.communities.plain).toContain("web platform");
    expect(ENVIRONMENT_EXPLAINERS.circles.plain).toContain("share investment ideas");
    expect(ENVIRONMENT_EXPLAINERS.clubs.plain).toContain("pool money");
  });

  it("audit dead ends fixed", () => {
    const detail = read("app/solo/[detail].tsx");
    expect(detail).not.toContain("added in a later release");
    expect(detail).toContain('router.push("/billing?product=elite" as never)');
    const dashboard = read("app/(tabs)/index.tsx");
    expect(dashboard).not.toContain("Connect a brokerage account on CoShares web");
    expect(dashboard).toContain("Connect a brokerage in the app with Elite");
    expect(dashboard).toContain("Groups that pool money");
    expect(dashboard).toContain("Groups that share ideas");
  });

  it("billing sells value before safeguards, honest unavailable retained", () => {
    const billing = read("app/billing.tsx");
    expect(billing.indexOf("What membership unlocks")).toBeLessThan(billing.indexOf("How billing stays safe"));
    expect(billing).toContain("iapUnavailableCopy");
    expect(billing).not.toContain("Apple purchase setup");
  });
});
