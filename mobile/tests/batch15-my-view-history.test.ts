import { describe, expect, it, vi } from "vitest";
vi.mock("../src/adapters/base44/transport", () => ({ createAuthenticatedBase44Client: vi.fn() }));
vi.mock("@contracts/v1", () => import("../contracts/v1"));
import {
  contributionInPeriod, contributionTotals, earliestContributionDay,
  isOwnContribution, shiftContributionPeriod,
} from "../src/features/club/contributions";
import { mergeMemberContributionData } from "../src/features/club/member-ledger";
import { fetchAllClubContributionPages, normalizeClubData } from "../src/adapters/base44/api";

// Batch 15 (Derrick Dec 21 11:55 PM screenshots):
// 1. My Contributions showed infojaylonford $30 rows Derrick inputted for
//    Jaylon — manual rows carry the ENTERER's id while the contributor
//    name/email names Jaylon. My view resolves the contributor.
// 2. Club Contributions data did not go before April 2025 — history must
//    page through every cursor and the navigator has no hard floor.
const roster = [
  { id: "mem-derrick", userId: "u-derrick", name: "Derrick", email: "derrick.anderson1996@gmail.com" },
  { id: "mem-jaylon", userId: "u-jaylon", name: "Jaylon Ford", email: "infojaylonford@gmail.com" },
];
const viewer = { id: "u-derrick", email: "derrick.anderson1996@gmail.com", name: "Derrick", membershipId: "mem-derrick" };

const payload = {
  section: "contributions", myTotalContributed: 40, clubTotalContributed: 100,
  manualContributions: { items: [
    // Derrick's own row.
    { id: "m-own", user_id: "u-derrick", user_name: "Derrick", amount: 20, status: "complete", created_date: "2026-09-18T12:00:00Z" },
    // Row Derrick entered FOR Jaylon: enterer id, contributor named by
    // email-prefix name exactly as the screenshot shows.
    { id: "m-jaylon", user_id: "u-derrick", entered_by: "u-derrick", user_name: "infojaylonford", amount: 30, status: "complete", created_date: "2026-09-18T12:00:00Z" },
    // Contributor fields present: they win over user_id.
    { id: "m-jaylon-2", user_id: "u-derrick", contributor_id: "u-jaylon", contributor_email: "infojaylonford@gmail.com", contributor_name: "Jaylon Ford", amount: 30, status: "complete", created_date: "2026-09-18T12:00:00Z" },
    // Unknown contributor entered by Derrick: never defaults into My view.
    { id: "m-unknown", user_id: "u-derrick", entered_by: "u-derrick", user_name: "Some Placeholder", amount: 20, status: "complete", created_date: "2026-09-18T12:00:00Z" },
  ], hasMore: false, nextCursor: null },
  stripeContributions: { items: [], hasMore: false, nextCursor: null },
  ledgerEntries: { items: [], hasMore: false, nextCursor: null },
};

describe("Batch 15 · My view shows only my records", () => {
  const result = normalizeClubData(payload, "club-havok", "contributions");
  const items = result.contributions.items;

  it("adapter captures enteredById and contributor identity first", () => {
    const jaylon2 = items.find(i => i.id === "m-jaylon-2")!;
    expect(jaylon2.userId).toBe("u-jaylon");
    expect(jaylon2.memberEmail).toBe("infojaylonford@gmail.com");
    expect(items.find(i => i.id === "m-jaylon")!.enteredById).toBe("u-derrick");
  });

  it("admin-entered rows for Jaylon and unknown contributors stay out of My view", () => {
    const mine = items.filter(i => isOwnContribution(i, viewer, roster));
    expect(mine.map(i => i.id)).toEqual(["m-own"]);
  });

  it("Club totals still include everyone, grouped by contributor", () => {
    const totals = contributionTotals(items, new Date("2026-09-15T12:00:00"), "month");
    const byName = Object.fromEntries(totals.map(t => [t.name, t.total]));
    expect(byName["Derrick"]).toBe(20);
    expect((byName["infojaylonford"] ?? 0) + (byName["Jaylon Ford"] ?? 0)).toBe(60);
    expect(totals.reduce((s, t) => s + t.total, 0)).toBe(100);
  });

  it("member ledger credits the contributor, not the enterer", () => {
    const merged = mergeMemberContributionData(roster, items, 100);
    expect(merged.find(m => m.userId === "u-derrick")!.contributionTotal).toBe(20);
    expect(merged.find(m => m.userId === "u-jaylon")!.contributionTotal).toBe(60);
  });

  it("name-only and email-only own rows still match; undeterminable rows do not", () => {
    expect(isOwnContribution({ userId: null, memberName: "Derrick", memberEmail: null }, viewer, roster)).toBe(true);
    expect(isOwnContribution({ userId: null, memberName: null, memberEmail: "Derrick.Anderson1996@gmail.com" }, viewer, roster)).toBe(true);
    expect(isOwnContribution({ userId: null, memberName: null, memberEmail: null }, viewer, roster)).toBe(false);
    expect(isOwnContribution({ userId: "mem-derrick", memberName: null, memberEmail: null }, viewer, roster)).toBe(true);
  });
});

describe("Batch 15 · history before April 2025", () => {
  it("navigator has no floor: months/years reach 2024 and earlier", () => {
    let anchor = new Date("2026-12-01T12:00:00");
    for (let i = 0; i < 30; i++) anchor = shiftContributionPeriod(anchor, "month", -1);
    expect(anchor.getFullYear()).toBe(2024);
    expect(anchor.getMonth()).toBe(5); // June 2024
  });

  it("2024 and early-2025 records land in their periods with correct totals", () => {
    const rows = [
      { id: "a", user_id: "u-derrick", user_name: "Derrick", amount: 25, date: "2024-11-10", week_key: "2024-11-10", status: "complete" },
      { id: "b", user_id: "u-jaylon", user_name: "Jaylon Ford", amount: 30, date: "2025-02-16", week_key: "2025-02-16", status: "complete" },
      { id: "c", user_id: "u-derrick", user_name: "Derrick", amount: 20, date: "2025-04-06", week_key: "2025-04-06", status: "complete" },
    ];
    const result = normalizeClubData({
      section: "contributions", myTotalContributed: 45, clubTotalContributed: 75,
      manualContributions: { items: rows, hasMore: false, nextCursor: null },
      stripeContributions: { items: [], hasMore: false, nextCursor: null },
      ledgerEntries: { items: [], hasMore: false, nextCursor: null },
    }, "club-havok", "contributions");
    const items = result.contributions.items;
    expect(earliestContributionDay(items)).toBe("2024-11-10");
    expect(items.filter(i => contributionInPeriod(i, new Date("2024-06-15T12:00:00"), "year"))).toHaveLength(1);
    const feb = contributionTotals(items, new Date("2025-02-01T12:00:00"), "month");
    expect(feb).toEqual([{ userId: "u-jaylon", name: "Jaylon Ford", total: 30, count: 1 }]);
  });

  it("more than 200 manual rows page through every cursor", async () => {
    const all = Array.from({ length: 450 }, (_, i) => ({
      id: `m-${i}`, user_id: "u-derrick", user_name: "Derrick", amount: 10,
      date: i < 50 ? "2024-06-02" : "2026-06-07", week_key: i < 50 ? "2024-06-02" : "2026-06-07", status: "complete",
    }));
    const page = (start: number) => ({
      manualContributions: {
        items: all.slice(start, start + 200),
        hasMore: start + 200 < all.length,
        nextCursor: start + 200 < all.length ? `c${start + 200}` : null,
      },
      stripeContributions: { items: [], hasMore: false, nextCursor: null },
      ledgerEntries: { items: [], hasMore: false, nextCursor: null },
    });
    const fetchNext = vi.fn(async (body: Record<string, unknown>) => {
      const cursor = String(body.cursor);
      return page(Number(cursor.slice(1)));
    });
    const merged = await fetchAllClubContributionPages(page(0), fetchNext);
    expect(fetchNext).toHaveBeenCalledTimes(2);
    expect(merged.manualContributions.items).toHaveLength(450);
    const result = normalizeClubData({ section: "contributions", ...merged }, "club-havok", "contributions");
    expect(result.contributions.items).toHaveLength(450);
    expect(earliestContributionDay(result.contributions.items)).toBe("2024-06-02");
  });

  it("a repeated cursor stops paging instead of spinning", async () => {
    const stuck = { manualContributions: { items: [{ id: "m1" }], hasMore: true, nextCursor: "same" } };
    const fetchNext = vi.fn(async () => stuck);
    const merged = await fetchAllClubContributionPages(stuck, fetchNext);
    expect(fetchNext).toHaveBeenCalledTimes(1);
    expect(merged.manualContributions.items).toHaveLength(1);
  });

  it("week submission reference supplies the true week; ambiguous rows stay honest", () => {
    const result = normalizeClubData({
      section: "contributions",
      manualContributions: { items: [
        { id: "m-linked", user_id: "u-derrick", user_name: "Derrick", amount: 20, status: "complete", week_submission_id: "sub-1", created_date: "2026-09-18T12:00:00Z" },
        { id: "m-unlinked", user_id: "u-derrick", user_name: "Derrick", amount: 20, status: "complete", created_date: "2026-09-18T12:00:00Z" },
      ], hasMore: false, nextCursor: null },
      stripeContributions: { items: [], hasMore: false, nextCursor: null },
      ledgerEntries: { items: [], hasMore: false, nextCursor: null },
      weekSubmissions: [
        { id: "sub-1", user_id: "u-derrick", user_name: "Derrick", week_key: "2025-03-02", week_start: "2025-03-02", week_end: "2025-03-08", total_amount: 20, status: "approved" },
      ],
    }, "club-havok", "contributions");
    const linked = result.contributions.items.find(i => i.id === "m-linked")!;
    expect(linked.date).toBe("2025-03-02");
    expect(linked.dateIsEntryDate).toBe(false);
    const unlinked = result.contributions.items.find(i => i.id === "m-unlinked")!;
    expect(unlinked.dateIsEntryDate).toBe(true);
  });
});
