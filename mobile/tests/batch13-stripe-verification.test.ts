import { describe, expect, it, vi } from "vitest";
vi.mock("../src/adapters/base44/transport", () => ({ createAuthenticatedBase44Client: vi.fn() }));
vi.mock("@contracts/v1", () => import("../contracts/v1"));
import { normalizeClubData } from "../src/adapters/base44/api";
import {
  clubStripePaymentState,
  memberStripePaymentState,
  mergeStripePaymentStates,
  normalizeStripePayment,
  parseStripeVerificationStatus,
  stripeGate,
} from "../src/features/club/stripe-verification";
import { BootstrapResponseSchema, DashboardResponseSchema, SoloOverviewSchema } from "../contracts/v1";

// Dec 21, 2026: Derrick verified on web (member badge Verified, Club Cash
// Account Verified) while mobile said "Verify your identity on CoShares
// web". Base44 now derives one shared Stripe Verification status per side
// (Verified / Pending / Not Started / Action Required): member side on the
// solo mobile overview, Club side on the club status list / Club overview.
// These tests pin mobile reading that status from every loader it uses.

const STATUSES = ["Verified", "Pending", "Not Started", "Action Required"] as const;

describe("shared Stripe Verification status parsing", () => {
  it("accepts every status value, case/underscore/space-insensitive", () => {
    for (const status of STATUSES) expect(parseStripeVerificationStatus(status)).toBe(status);
    expect(parseStripeVerificationStatus("verified")).toBe("Verified");
    expect(parseStripeVerificationStatus("NOT_STARTED")).toBe("Not Started");
    expect(parseStripeVerificationStatus("action-required")).toBe("Action Required");
    expect(parseStripeVerificationStatus(" Pending ")).toBe("Pending");
    expect(parseStripeVerificationStatus("complete")).toBe("Verified");
    expect(parseStripeVerificationStatus("restricted")).toBe("Action Required");
    expect(parseStripeVerificationStatus("active")).toBeNull();
    expect(parseStripeVerificationStatus(undefined)).toBeNull();
    expect(parseStripeVerificationStatus(42)).toBeNull();
  });
});

describe("member side from the solo mobile overview", () => {
  it.each(STATUSES)("reads stripe_verification=%s from the overview root", (status) => {
    const state = memberStripePaymentState({ stripe_verification: status });
    expect(state.memberVerificationKnown).toBe(true);
    expect(state.memberVerificationStatus).toBe(status);
    expect(state.memberVerified).toBe(status === "Verified");
  });

  it("reads camelCase and identity-nested variants", () => {
    expect(memberStripePaymentState({ stripeVerification: "Verified" }).memberVerified).toBe(true);
    expect(memberStripePaymentState({ identity: { stripe_verification: "Pending" } }).memberVerificationStatus).toBe("Pending");
    expect(memberStripePaymentState({ identity: { verification_status: "verified" } }).memberVerified).toBe(true);
    expect(memberStripePaymentState({ verification_status: "action_required" }).memberVerificationStatus).toBe("Action Required");
    expect(memberStripePaymentState({}).memberVerificationKnown).toBe(false);
  });

  it("survives SoloOverviewSchema parsing instead of being stripped", () => {
    const parsed = SoloOverviewSchema.parse({
      apiVersion: "v1", generatedAt: "2026-12-21T23:29:00Z",
      stripe_verification: "Verified",
      identity: { soloProfileId: "s1", userId: "u1", displayName: "Derrick", investmentStrategy: null, strategyNotes: null, wizardCompleted: true, onboardingSteps: [], createdAt: null, updatedAt: null, stripe_verification: "Verified" },
      summary: { portfolioValue: 0, investedValue: 0, cashValue: 0, holdingsCount: 0, accountsCount: 0, activityCount: 0 },
      brokerage: { connected: false, activeSource: null, brokerageName: null, status: null, lastSynced: null, lastTxSyncDate: null, accountCount: 0, txSynced: false, initialBackfillCompleted: false },
      subscription: { tier: "elite", status: "active", currentPeriodStart: null, currentPeriodEnd: null, monthlyCredits: 0, creditsBalance: 0, creditsUsed: 0, reservedCredits: 0, lastGrantDate: null },
      credits: { eliteAvailable: 0, eliteBalance: 0, eliteUsed: 0, eliteMonthlyCredits: 0, purchasedBalance: 0, purchasedUsed: 0, purchasedAvailable: 0, totalAvailable: 0 },
      permissions: { connecttradeAiEnabled: false, connecttradeAiRoles: [], notifications: {} },
    });
    expect(memberStripePaymentState(parsed).memberVerified).toBe(true);
  });
});

describe("Club side from the club status list / Club overview", () => {
  it.each(STATUSES)("reads stripe_verification=%s from a club list row", (status) => {
    const state = clubStripePaymentState({ id: "club-1", stripe_verification: status });
    expect(state.clubVerificationKnown).toBe(true);
    expect(state.clubVerificationStatus).toBe(status);
    expect(state.clubVerified).toBe(status === "Verified");
  });

  it("reads cash-account and connected-account variants", () => {
    expect(clubStripePaymentState({ cashAccount: { onboarding_status: "complete", stripe_account_id: "acct_1" } }).clubVerified).toBe(true);
    expect(clubStripePaymentState({ club_cash_account: { status: "Verified" } }).clubVerified).toBe(true);
    expect(clubStripePaymentState({ clubStripeAccount: { onboarding_status: "complete", charges_enabled: false } }).clubVerificationStatus).toBe("Action Required");
    expect(clubStripePaymentState({ clubStripeAccount: { onboarding_status: "in_progress" } }).clubVerificationStatus).toBe("Pending");
    expect(clubStripePaymentState({}).clubVerificationKnown).toBe(false);
  });

  it("survives dashboard and bootstrap club-list parsing", () => {
    const dashboard = DashboardResponseSchema.parse({
      soloPortfolioValue: 0, soloHasConnection: false, soloProfileId: "s1",
      activeClubs: 1, activeCircles: 0, clubIndividualValue: 0, totalValue: 0, networkSize: 0,
      dashboard: {
        apiVersion: "v1",
        user: { id: "u1", displayName: "Derrick", email: "d@example.com" },
        clubs: [{ id: "club-1", displayName: "Club", roleInClub: "admin", stripe_verification: "Verified" }],
        circles: [],
      },
    });
    expect(clubStripePaymentState(dashboard.dashboard.clubs[0]).clubVerified).toBe(true);
    const bootstrap = BootstrapResponseSchema.parse({
      apiVersion: "v1",
      user: { id: "u1", displayName: "Derrick" },
      environments: [{ environment: "club", environmentId: "club-1", name: "Club", role: "admin", capabilities: [], stripeVerification: "Pending" }],
    });
    expect(clubStripePaymentState(bootstrap.environments[0]).clubVerificationStatus).toBe("Pending");
  });
});

describe("Club payload normalization (every section already fetched)", () => {
  it("reads the Club status from club identity, overview, and root sections", () => {
    expect(normalizeStripePayment({ club: { stripe_verification: "Verified" } }).clubVerified).toBe(true);
    expect(normalizeStripePayment({ overview: { stripeVerification: "Action Required" } }).clubVerificationStatus).toBe("Action Required");
    expect(normalizeStripePayment({ stripe_verification: "Verified" }).clubVerified).toBe(true);
    // A bare Club-payload status is the Club's, never the member's.
    expect(normalizeStripePayment({ stripe_verification: "Verified" }).memberVerificationKnown).toBe(false);
  });

  it("reads member identity shapes web used, without inventing them", () => {
    expect(normalizeStripePayment({ identityVerification: { verification_status: "verified" } }).memberVerified).toBe(true);
    expect(normalizeStripePayment({ contributionPayment: { memberVerified: true, clubVerified: true } }).stripeEnabled).toBe(true);
    const empty = normalizeStripePayment({ ledgerEntries: { items: [] } });
    expect(empty).toMatchObject({ memberVerificationKnown: false, clubVerificationKnown: false, stripeEnabled: false });
  });

  it("explicit Pending beats legacy stripeStatus.available; available fills only unknown sides", () => {
    const pending = normalizeStripePayment({
      stripeStatus: { available: true },
      identityVerification: { stripe_verification: "Pending" },
      club: { stripe_verification: "Verified" },
    });
    expect(pending.memberVerified).toBe(false);
    expect(stripeGate(pending).ready).toBe(false);
    const legacy = normalizeStripePayment({ stripeStatus: { available: true, reason: null } });
    expect(legacy).toMatchObject({ memberVerified: true, clubVerified: true, stripeEnabled: true });
  });

  it("settings toggle off blocks even when both sides are Verified", () => {
    const off = normalizeStripePayment({
      club: { stripe_verification: "Verified" },
      identityVerification: { verification_status: "verified" },
      settings: { stripe_contributions_enabled: false },
    });
    expect(off.stripeEnabled).toBe(false);
    expect(stripeGate(off).kind).toBe("stripe_disabled");
  });

  it("normalizeClubData carries status, member rows, and club identity through", () => {
    const result = normalizeClubData({
      club: { id: "club-1", name: "Club", stripe_verification: "Verified" },
      members: [{ id: "m1", userId: "u1", userName: "Derrick", stripe_verification: "Verified" }],
      ledgerEntries: { items: [] },
    }, "club-1", "members");
    expect(result.contributions.payment.clubVerified).toBe(true);
    expect(result.contributions.payment.clubVerificationStatus).toBe("Verified");
    expect((result.club as any).stripeVerification).toBe("Verified");
    expect(result.more.members[0]).toMatchObject({ memberVerified: true, memberVerificationStatus: "Verified" });
  });
});

describe("merge across fetched payloads", () => {
  it("authoritative loaders merged last win; unknown never overwrites known", () => {
    const merged = mergeStripePaymentStates([
      normalizeStripePayment({ club: { stripe_verification: "Pending" } }),
      clubStripePaymentState({ stripe_verification: "Verified" }),
      memberStripePaymentState({ stripe_verification: "Verified" }),
      memberStripePaymentState({}),
      clubStripePaymentState(undefined),
    ]);
    expect(merged).toMatchObject({ memberVerified: true, clubVerified: true, stripeEnabled: true });
    expect(stripeGate(merged).ready).toBe(true);
  });

  it("a later Action Required replaces an earlier Verified (restriction)", () => {
    const merged = mergeStripePaymentStates([
      clubStripePaymentState({ stripe_verification: "Verified" }),
      memberStripePaymentState({ stripe_verification: "Verified" }),
      clubStripePaymentState({ stripe_verification: "Action Required" }),
    ]);
    expect(merged.clubVerified).toBe(false);
    expect(stripeGate(merged).kind).toBe("club_not_verified");
  });
});

describe("gate reasons name the actual status per side", () => {
  const both = (member: string, club: string) => mergeStripePaymentStates([
    memberStripePaymentState({ stripe_verification: member }),
    clubStripePaymentState({ stripe_verification: club }),
  ]);

  it("ready only when both sides read Verified", () => {
    expect(stripeGate(both("Verified", "Verified"))).toMatchObject({ ready: true, kind: "ready" });
    for (const status of ["Pending", "Not Started", "Action Required"]) {
      expect(stripeGate(both(status, "Verified")).ready).toBe(false);
      expect(stripeGate(both("Verified", status)).ready).toBe(false);
    }
  });

  it.each(["Pending", "Not Started", "Action Required"])("member %s is named, club Verified is not blamed", (status) => {
    const gate = stripeGate(both(status, "Verified"));
    expect(gate.kind).toBe("member_not_verified");
    expect(gate.reason).toContain(`identity verification is ${status}`);
    expect(gate.reason).not.toContain("cash account");
  });

  it.each(["Pending", "Not Started", "Action Required"])("club %s is named, member Verified is not told to verify", (status) => {
    const gate = stripeGate(both("Verified", status));
    expect(gate.kind).toBe("club_not_verified");
    expect(gate.reason).toContain(`cash account verification is ${status}`);
    expect(gate.reason).not.toContain("Verify your identity");
  });

  it("both sides not verified names both statuses", () => {
    const gate = stripeGate(both("Pending", "Action Required"));
    expect(gate.reason).toContain("identity verification is Pending");
    expect(gate.reason).toContain("cash account verification is Action Required");
  });

  it("missing status data never tells a verified member to verify again", () => {
    const gate = stripeGate(normalizeStripePayment({ ledgerEntries: { items: [] } }));
    expect(gate.kind).toBe("verification_data_missing");
    expect(gate.reason).toContain("did not come through to the app yet");
    expect(gate.reason).toContain("you do not need to verify again");
    expect(gate.reason).not.toContain("Verify your identity on CoShares web to unlock");
    const memberOnly = stripeGate(mergeStripePaymentStates([
      clubStripePaymentState({ stripe_verification: "Verified" }),
    ]));
    expect(memberOnly.kind).toBe("verification_data_missing");
    expect(memberOnly.reason).toContain("Your identity verification status");
  });

  it("admin entering for another member stays manual-only", () => {
    expect(stripeGate(both("Verified", "Verified"), false).kind).toBe("other_member");
  });
});
