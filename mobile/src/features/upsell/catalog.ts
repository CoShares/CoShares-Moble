// General upsell catalog (Batch 17). One source for every product pitch in
// the app, so copy, prices, and gates stay consistent and testable.
// Prices are Derrick's recorded prices only. Premium Club and Premium
// Circle are both $25/month (Derrick, Dec 23).
// Trial copy is only produced when the server payload confirms eligibility.

export type UpsellProductId = "elite" | "premium-circle" | "premium-club" | "ai-credits";

export type UpsellOffer = {
  product: UpsellProductId;
  eyebrow: string;
  title: string;
  copy: string;
  benefits: string[];
  priceLabel: string | null;
  ctaLabel: string;
  route: string;
};

export const ELITE_PRICE_LABEL = "$5/month";
export const PREMIUM_CIRCLE_PRICE_LABEL = "$25/month · up to 40 members";
export const PREMIUM_CLUB_PRICE_LABEL = "$25/month";
export const AI_CREDIT_PACKS = [
  { price: 5, credits: 150 },
  { price: 10, credits: 350 },
  { price: 20, credits: 800 },
] as const;

export function eliteOffer(options: { trialEligible?: boolean; context?: "connect" | "reports" | "coach" | "general" } = {}): UpsellOffer {
  const lead =
    options.context === "connect"
      ? "Brokerage connection is an Elite feature. Connect your accounts and see every holding, trade, and report in one place."
      : options.context === "reports"
        ? "Advanced reports are an Elite feature — deeper analysis across every account you connect."
        : options.context === "coach"
          ? "Elite includes monthly AI Coach credits, so Coach can work from your real portfolio."
          : "Elite is the key to your connected portfolio on CoShares.";
  return {
    product: "elite",
    eyebrow: "COSHARES ELITE",
    title: "Unlock Elite",
    copy: options.trialEligible === false ? lead : `${lead} Start with 1 month free.`,
    benefits: ["Connect your brokerage accounts", "Advanced reports across all accounts", "Monthly AI Coach credits"],
    // Derrick, Dec 22: Elite leads with the 1 month free trial. Only a payload
    // that says trial already used / ineligible removes it for that member.
    priceLabel: options.trialEligible === false ? ELITE_PRICE_LABEL : `1 month free, then ${ELITE_PRICE_LABEL}`,
    ctaLabel: options.trialEligible === false ? "See Elite options" : "Start 1 month free",
    route: "/billing?product=elite",
  };
}

// The Connect gate: teach before the wall. Unknown eligibility (payload not
// loaded yet) must not open the picker either — that is the picker-then-error
// funnel this replaces. Elite members pass straight through.
export function connectGate(isElite: boolean | null | undefined): "paywall" | "checking" | "open" {
  if (isElite === true) return "open";
  if (isElite === false) return "paywall";
  return "checking";
}

export function premiumCircleOffer(options: { isAdmin: boolean; circleId?: string }): UpsellOffer {
  return {
    product: "premium-circle",
    eyebrow: "PREMIUM CIRCLE",
    title: "See how the group is really doing",
    copy: options.isAdmin
      ? "Premium turns your Circle into a comparison environment — members track performance against the group, with Coach and reporting for leaders."
      : "Premium unlocks group performance comparison, AI Coach, and leader reporting for this Circle. Ask your Circle admin to upgrade.",
    benefits: ["Performance comparison environment", "AI Coach for the group", "Leader reporting", "Room for up to 40 members"],
    priceLabel: PREMIUM_CIRCLE_PRICE_LABEL,
    ctaLabel: options.isAdmin ? "Upgrade this Circle" : "See what Premium includes",
    route: options.circleId ? `/billing?product=premium-circle&contextId=${encodeURIComponent(options.circleId)}` : "/billing?product=premium-circle",
  };
}

export function premiumClubOffer(options: { clubId?: string } = {}): UpsellOffer {
  return {
    product: "premium-club",
    eyebrow: "PREMIUM CLUB",
    title: "Premium Club tools",
    copy: "Advanced Club reports, brokerage connection, and AI Coach for your Club live in Premium Club.",
    benefits: ["Advanced financial and annual reports", "Club brokerage connection", "AI Coach for the Club"],
    priceLabel: PREMIUM_CLUB_PRICE_LABEL,
    ctaLabel: "Upgrade this Club",
    route: options.clubId ? `/billing?product=premium-club&contextId=${encodeURIComponent(options.clubId)}` : "/billing?product=premium-club",
  };
}

export function aiCreditsOffer(balance: number | null | undefined): UpsellOffer | null {
  if (balance == null || balance > 25) return null;
  const empty = balance <= 0;
  return {
    product: "ai-credits",
    eyebrow: "AI COACH CREDITS",
    title: empty ? "You're out of Coach credits" : "Coach credits are running low",
    copy: empty
      ? "Add a credit pack to keep asking Coach about your portfolio, or go Elite for monthly credits."
      : `You have ${balance} credits left. Add a pack so Coach never stops mid-question.`,
    benefits: AI_CREDIT_PACKS.map((pack) => `$${pack.price} · ${pack.credits} credits`),
    priceLabel: null,
    ctaLabel: "See credit packs",
    route: "/billing",
  };
}

export type EnvironmentExplainer = { label: string; plain: string; offer: UpsellOffer | null };

export const ENVIRONMENT_EXPLAINERS: Record<"solo" | "circles" | "clubs" | "communities" | "organizations", EnvironmentExplainer> = {
  solo: { label: "Solo", plain: "Your own accounts and reports, private to you.", offer: null },
  circles: { label: "Circles", plain: "Groups that share investment ideas — no money pooled.", offer: null },
  clubs: { label: "Clubs", plain: "Groups that pool money and invest together.", offer: null },
  // Community and Organization are not in the app yet (Derrick, Dec 22):
  // plain explanation and honest web-only labeling only, no upgrade pitch.
  communities: { label: "Communities", plain: "Larger groups, managed on the CoShares web platform today.", offer: null },
  organizations: { label: "Organizations", plain: "Networks running many groups, managed on the CoShares web platform today.", offer: null },
};

export const BILLING_BENEFITS: { title: string; copy: string }[] = [
  { title: "Connect your brokerages", copy: "Elite connects your accounts so holdings, trades, and performance live in one place." },
  { title: "Advanced reports", copy: "Deeper analysis across every connected account — the full picture, not screenshots." },
  { title: "AI Coach credits", copy: "Monthly credits so Coach can answer from your real portfolio." },
  { title: "Group tools", copy: "Premium Circle and Premium Club give leaders comparison, reporting, and room to grow." },
];

// Back-compat alias; user-facing name is Premium Club (Derrick, Dec 23).
export const clubPremiumOffer = premiumClubOffer;
