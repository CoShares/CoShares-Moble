import { describe, expect, it, vi } from "vitest";
vi.mock("../src/adapters/base44/transport", () => ({ createAuthenticatedBase44Client: vi.fn() }));
vi.mock("@contracts/v1", () => import("../contracts/v1"));
import { contributionInPeriod, dateKey } from "../src/features/club/contributions";
import { stripeGate } from "../src/features/club/stripe-verification";
import { mergeClubContributionPages, normalizeClubData } from "../src/adapters/base44/api";

// Batch 14: Derrick pasted mobileGetClubData (Dec 21 11:42 PM). The
// contributions section returns manualContributions (dated), 
// stripeContributions, ledgerEntries (no date/week_key in the DTO),
// weekSubmissions, server totals, and stripeVerification eligibility.
const AMOUNTS = [
  ...Array.from({ length: 180 }, () => 35),
  ...Array.from({ length: 30 }, () => 20),
  ...Array.from({ length: 20 }, () => 9),
]; // 230 rows, $7,080
function sundaysOf2026(): string[] {
  const days: string[] = [];
  const cursor = new Date(2026, 0, 4, 12);
  while (cursor.getFullYear() === 2026) {
    days.push(dateKey(cursor));
    cursor.setDate(cursor.getDate() + 7);
  }
  return days;
}
const SUNDAYS = sundaysOf2026();
const manual = AMOUNTS.map((amount, i) => {
  const week = SUNDAYS[i % SUNDAYS.length];
  const day = new Date(`${week}T12:00:00`); day.setDate(day.getDate() + (i % 7));
  return { id: `manual-${i}`, user_id: "u1", user_name: "Derrick Anderson", amount,
    date: day.getFullYear() === 2026 ? dateKey(day) : week, week_key: week, status: "approved", created_date: "2026-11-06T18:00:00Z" };
});
const ledger = AMOUNTS.map((amount, i) => ({ id: `entry-${i}`, user_id: "u1",
  user_name: "Derrick Anderson", amount, entry_type: "contribution",
  status: "approved", created_date: "2026-11-06T18:00:00Z" }));

describe("Batch 14 · dated contribution sources", () => {
  it("230 dated manual rows + undated ledger twins: spread true weeks, $7,080, no duplicates", () => {
    const result = normalizeClubData({
      section: "contributions", myTotalContributed: 7080, clubTotalContributed: 7080,
      manualContributions: { items: manual, hasMore: false, nextCursor: null },
      stripeContributions: { items: [], hasMore: false, nextCursor: null },
      ledgerEntries: { items: ledger, hasMore: false, nextCursor: null },
      stripeVerification: { member: "Verified", club: "Verified", eligible: true },
    }, "club-havok", "contributions");
    expect(result.contributions.items).toHaveLength(230);
    expect(result.contributions.total).toBe(7080); // approved-manual sum; ledger twins ignored
    const year = result.contributions.items.filter(i => contributionInPeriod(i, new Date("2026-06-15T12:00:00"), "year"));
    expect(year).toHaveLength(230);
    expect(year.reduce((s, i) => s + i.amount, 0)).toBe(7080);
    expect(result.contributions.items.every(i => !i.dateIsEntryDate)).toBe(true);
    const months = new Set(result.contributions.items.map(i => String(i.date).slice(0, 7)));
    expect(months.size).toBeGreaterThan(6);
    expect(stripeGate(result.contributions.payment).ready).toBe(true);
  });

  it("ledger entries never enter records; settled Stripe dropped, pending Stripe displays (Batch 18)", () => {
    const result = normalizeClubData({
      section: "contributions", myTotalContributed: 65, clubTotalContributed: 65,
      manualContributions: { items: [
        { id: "m1", user_id: "u1", amount: 100, date: "2026-03-02", week_key: "2026-03-01", status: "approved" },
        // Approved manual twin of the settled Stripe row s2: counted once.
        { id: "m2", user_id: "u1", amount: 25, date: "2026-03-04", week_key: "2026-03-01", status: "approved", source: "stripe" },
      ]},
      stripeContributions: { items: [
        { id: "s1", user_id: "u1", contribution_amount: 50, date: "2026-03-03", week_key: "2026-03-01", payment_status: "pending" },
        { id: "s2", user_id: "u1", contribution_amount: 25, date: "2026-03-04", week_key: "2026-03-01", payment_status: "completed", manual_contribution_id: "m2" },
        { id: "s3", user_id: "u1", contribution_amount: 40, date: "2026-03-05", week_key: "2026-03-01", payment_status: "failed" },
      ]},
      ledgerEntries: { items: [
        { id: "e1", user_id: "u1", amount: 100, entry_type: "contribution", created_date: "2026-03-02T12:00:00Z" },
        { id: "e3", user_id: "u1", amount: -60, entry_type: "reversal", created_date: "2026-03-05T12:00:00Z" },
        { id: "e4", user_id: "u2", amount: 40, entry_type: "contribution", created_date: "2026-03-06T12:00:00Z" },
      ]},
      stripeVerification: { memberIdentity: { status: "Verified" }, clubAccount: { status: "Action Required" } },
    }, "club-havok", "contributions");
    const ids = result.contributions.items.map(i => i.id).sort();
    expect(ids).toEqual(["m1", "m2", "s1"]); // pending Stripe displays, never counts
    expect(result.contributions.items.find(i => i.id === "s1")).toMatchObject({ approved: false, pending: true });
    expect(result.contributions.total).toBe(125); // approved manual only
    const gate = stripeGate(result.contributions.payment);
    expect(gate.ready).toBe(false);
    expect(gate.kind).toBe("club_not_verified");
  });

  it("eligibility variants: booleans and eligible-only", () => {
    const a = normalizeClubData({ section: "contributions",
      stripeVerification: { member_verified: true, club_verified: true } }, "c", "contributions");
    expect(stripeGate(a.contributions.payment).ready).toBe(true);
    const b = normalizeClubData({ section: "contributions",
      stripeVerification: { eligible: true } }, "c", "contributions");
    expect(stripeGate(b.contributions.payment).ready).toBe(true);
    const c = normalizeClubData({ section: "contributions",
      stripeVerification: { member_status: "Pending", club_status: "Verified" } }, "c", "contributions");
    expect(stripeGate(c.contributions.payment).kind).toBe("member_not_verified");
  });

  it("pagination merges manual, stripe, and ledger pages together", () => {
    const merged = mergeClubContributionPages(
      { manualContributions: { items: [{ id: "m1" }], hasMore: true, nextCursor: "p2" },
        ledgerEntries: { items: [{ id: "e1" }], hasMore: true, nextCursor: "p2" } },
      [{ manualContributions: { items: [{ id: "m1" }, { id: "m2" }], hasMore: false },
         ledgerEntries: { items: [{ id: "e2" }], hasMore: false } }],
    );
    expect(merged.manualContributions.items.map((i: any) => i.id)).toEqual(["m1", "m2"]);
    expect(merged.ledgerEntries.items.map((i: any) => i.id)).toEqual(["e1", "e2"]);
  });
});
