import { describe, expect, it, vi } from "vitest";
vi.mock("../src/adapters/base44/transport", () => ({ createAuthenticatedBase44Client: vi.fn() }));
vi.mock("@contracts/v1", () => import("../contracts/v1"));
import {
  approvedContributionSum, computeCatchUp, contributionInPeriod, contributionTotals,
  isApprovedContribution, isOwnContribution, isPendingContribution, parseCatchUpPeriods,
  periodApprovedTotal, resolveContributionDate, sortContributionsByDate, undatedContributions,
} from "../src/features/club/contributions";
import { mergeMemberContributionData } from "../src/features/club/member-ledger";
import { fetchAllClubContributionPages, mergeClubContributionPages, normalizeClubData } from "../src/adapters/base44/api";
import { preserveVerifiedSnapshot } from "../src/query/snapshots";

// Batch 18 (Derrick Dec 22, 2026): mirror web contributions exactly.
// ManualContribution is the one record set; approved rows only in
// totals/ownership, grouped by user_id; Stripe pending display only;
// LedgerEntry never in records; date authoritative; all-time from the
// approved-manual sum; snapshot + pagination honesty. Zero Base44
// credits: every payload here is a local fixture.

const normalize = (payload: unknown) => normalizeClubData(payload, "club-1", "contributions");

describe("Batch 18 · placeholder double-count and assignment aftermath", () => {
  const beforeAssignment = {
    section: "contributions",
    myTotalContributed: 999, clubTotalContributed: 999, // server LedgerEntry sums: ignored
    manualContributions: { items: [
      { id: "m-ph-1", user_id: "placeholder-1", user_name: "Offline Member", amount: 35, status: "approved", date: "2026-03-02", week_key: "2026-03-01" },
      { id: "m-ph-2", user_id: "placeholder-1", user_name: "Offline Member", amount: 35, status: "approved", date: "2026-03-09", week_key: "2026-03-08" },
      { id: "m-real-1", user_id: "u-real", user_name: "Real Member", user_email: "real@example.com", amount: 35, status: "approved", date: "2026-03-02", week_key: "2026-03-01" },
    ], hasMore: false, nextCursor: null },
    stripeContributions: { items: [], hasMore: false, nextCursor: null },
    // Ledger twins under mismatched identities: the old merge kept them
    // as extra rows/groups. They never enter records now.
    ledgerEntries: { items: [
      { id: "e-ph-1", user_id: "placeholder-1", amount: 35, entry_type: "contribution", created_date: "2026-03-02T12:00:00Z" },
      { id: "e-ph-2", user_id: "u-admin", amount: 35, entry_type: "contribution", created_date: "2026-03-09T12:00:00Z" },
      { id: "e-real-1", user_id: "u-real", amount: 35, entry_type: "contribution", created_date: "2026-03-02T12:00:00Z" },
    ], hasMore: false, nextCursor: null },
    placeholders: [{ id: "placeholder-1", displayName: "Offline Member", status: "active" }],
  };

  it("placeholder money counts once, under the placeholder id, named from the placeholders list", () => {
    const result = normalize(beforeAssignment);
    expect(result.contributions.items.map(i => i.id).sort()).toEqual(["m-ph-1", "m-ph-2", "m-real-1"]);
    expect(result.contributions.total).toBe(105);
    const totals = contributionTotals(result.contributions.items, new Date("2026-03-15T12:00:00"), "month");
    expect(totals).toEqual([
      { userId: "placeholder-1", name: "Offline Member", total: 70, count: 2 },
      { userId: "u-real", name: "Real Member", total: 35, count: 1 },
    ]);
  });

  it("placeholder name falls back to row user_name when the list is absent (non-admin)", () => {
    const { placeholders, ...rest } = beforeAssignment;
    const result = normalize(rest);
    const totals = contributionTotals(result.contributions.items, new Date("2026-03-15T12:00:00"), "month");
    expect(totals.find(t => t.userId === "placeholder-1")?.name).toBe("Offline Member");
    expect(result.contributions.total).toBe(105); // still counts for everyone
  });

  it("after web assignment rows carry the real user_id; stale ledger placeholder rows invent no phantom group", () => {
    const result = normalize({
      section: "contributions",
      manualContributions: { items: [
        { id: "m-ph-1", user_id: "u-real", user_name: "Real Member", user_email: "real@example.com", amount: 35, status: "approved", date: "2026-03-02", week_key: "2026-03-01" },
        { id: "m-ph-2", user_id: "u-real", user_name: "Real Member", user_email: "real@example.com", amount: 35, status: "approved", date: "2026-03-09", week_key: "2026-03-08" },
        { id: "m-real-1", user_id: "u-real", user_name: "Real Member", user_email: "real@example.com", amount: 35, status: "approved", date: "2026-03-02", week_key: "2026-03-01" },
      ], hasMore: false, nextCursor: null },
      // Assignment migrates manual rows only; a LedgerEntry still carrying
      // the placeholder id must not become a phantom placeholder group.
      ledgerEntries: { items: [
        { id: "e-ph-1", user_id: "placeholder-1", amount: 35, entry_type: "contribution", created_date: "2026-03-02T12:00:00Z" },
      ], hasMore: false, nextCursor: null },
      placeholders: [{ id: "placeholder-1", displayName: "Offline Member", status: "assigned", assigned_user_id: "u-real" }],
    });
    expect(result.contributions.total).toBe(105);
    const totals = contributionTotals(result.contributions.items, new Date("2026-03-15T12:00:00"), "month");
    expect(totals).toEqual([{ userId: "u-real", name: "Real Member", total: 105, count: 3 }]);
    const roster = [{ id: "mem-real", userId: "u-real", name: "Real Member", email: "real@example.com" }];
    const merged = mergeMemberContributionData(roster, result.contributions.items, result.contributions.total);
    expect(merged[0].contributionTotal).toBe(105);
    expect(merged[0].ownershipPercent).toBe(100);
  });
});

describe("Batch 18 · Stripe twin counted once, pending display only", () => {
  it("settled Stripe dropped, its approved manual twin counts; pending/processing show pending", () => {
    const result = normalize({
      section: "contributions",
      manualContributions: { items: [
        { id: "m-stripe-twin", user_id: "u1", user_name: "Alex", amount: 50, status: "approved", source: "stripe", date: "2026-03-03", week_key: "2026-03-01" },
      ], hasMore: false, nextCursor: null },
      stripeContributions: { items: [
        { id: "s-settled", user_id: "u1", contribution_amount: 50, date: "2026-03-03", week_key: "2026-03-01", payment_status: "completed", manual_contribution_id: "m-stripe-twin" },
        { id: "s-pending", user_id: "u1", contribution_amount: 50, date: "2026-03-10", week_key: "2026-03-08", payment_status: "pending" },
        { id: "s-processing", user_id: "u1", contribution_amount: 20, date: "2026-03-10", week_key: "2026-03-08", payment_status: "processing" },
        { id: "s-refunded", user_id: "u1", contribution_amount: 50, date: "2026-03-03", week_key: "2026-03-01", payment_status: "refunded" },
      ], hasMore: false, nextCursor: null },
      ledgerEntries: { items: [
        { id: "e1", user_id: "u1", amount: 50, entry_type: "contribution", created_date: "2026-03-03T12:00:00Z" },
      ], hasMore: false, nextCursor: null },
    });
    expect(result.contributions.items.map(i => i.id).sort()).toEqual(["m-stripe-twin", "s-pending", "s-processing"]);
    expect(result.contributions.total).toBe(50);
    expect(periodApprovedTotal(result.contributions.items, new Date("2026-03-15T12:00:00"), "month")).toBe(50);
    for (const id of ["s-pending", "s-processing"]) {
      const row = result.contributions.items.find(i => i.id === id)!;
      expect(isPendingContribution(row)).toBe(true);
      expect(isApprovedContribution(row)).toBe(false);
    }
  });
});

describe("Batch 18 · draft/submitted pending, rejected excluded, approved via submission", () => {
  const payload = {
    section: "contributions",
    manualContributions: { items: [
      { id: "m-approved", user_id: "u1", user_name: "Alex", amount: 100, status: "approved", date: "2026-03-02", week_key: "2026-03-01" },
      { id: "m-draft", user_id: "u1", user_name: "Alex", amount: 40, status: "draft", date: "2026-03-03", week_key: "2026-03-01" },
      { id: "m-submitted", user_id: "u1", user_name: "Alex", amount: 30, status: "submitted", date: "2026-03-04", week_key: "2026-03-01", week_submission_id: "sub-pending" },
      { id: "m-via-submission", user_id: "u2", user_name: "Blair", amount: 60, status: "submitted", date: "2026-03-04", week_key: "2026-03-01", week_submission_id: "sub-approved" },
      { id: "m-rejected", user_id: "u1", user_name: "Alex", amount: 999, status: "rejected", date: "2026-03-05", week_key: "2026-03-01" },
    ], hasMore: false, nextCursor: null },
    weekSubmissions: [
      { id: "sub-pending", user_id: "u1", user_name: "Alex", week_key: "2026-03-01", week_start: "2026-03-01", week_end: "2026-03-07", total_amount: 70, status: "submitted" },
      { id: "sub-approved", user_id: "u2", user_name: "Blair", week_key: "2026-03-01", week_start: "2026-03-01", week_end: "2026-03-07", total_amount: 60, status: "approved" },
    ],
  };

  it("totals count approved + approved-via-submission only; draft/submitted display pending", () => {
    const result = normalize(payload);
    const ids = result.contributions.items.map(i => i.id);
    expect(ids).not.toContain("m-rejected");
    expect(result.contributions.total).toBe(160);
    expect(periodApprovedTotal(result.contributions.items, new Date("2026-03-15T12:00:00"), "month")).toBe(160);
    const byId = Object.fromEntries(result.contributions.items.map(i => [i.id, i]));
    expect(byId["m-via-submission"]).toMatchObject({ approved: true, pending: false });
    expect(byId["m-draft"]).toMatchObject({ approved: false, pending: true });
    expect(byId["m-submitted"]).toMatchObject({ approved: false, pending: true });
    const totals = contributionTotals(result.contributions.items, new Date("2026-03-15T12:00:00"), "month");
    expect(totals).toEqual([
      { userId: "u1", name: "Alex", total: 100, count: 1 },
      { userId: "u2", name: "Blair", total: 60, count: 1 },
    ]);
    // Ownership follows the same approved set.
    const roster = [
      { id: "mem-1", userId: "u1", name: "Alex", email: "alex@example.com" },
      { id: "mem-2", userId: "u2", name: "Blair", email: "blair@example.com" },
    ];
    const merged = mergeMemberContributionData(roster, result.contributions.items, result.contributions.total);
    expect(merged.map(m => m.contributionTotal)).toEqual([100, 60]);
    expect(merged[0].ownershipPercent).toBeCloseTo(62.5);
  });
});

describe("Batch 18 · reload identical, deterministic ordering", () => {
  const rows = [
    { id: "b", user_id: "u1", user_name: "Alex", amount: 20, status: "approved", date: "2026-03-02", week_key: "2026-03-01" },
    { id: "a", user_id: "u1", user_name: "Alex", amount: 20, status: "approved", date: "2026-03-02", week_key: "2026-03-01" },
    { id: "c", user_id: "u2", user_name: "Blair", amount: 30, status: "approved", date: "2026-03-09", week_key: "2026-03-08" },
    { id: "d", user_id: "u2", user_name: "Blair", amount: 30, status: "draft", date: "2026-03-09", week_key: "2026-03-08" },
    { id: "e", user_id: "u1", user_name: "Alex", amount: 10, status: "approved", created_date: "2026-03-10T12:00:00Z" },
  ];
  it("same data in any server order: same order, same totals", () => {
    const first = normalize({ manualContributions: { items: rows } });
    const second = normalize({ manualContributions: { items: [...rows].reverse() } });
    expect(second.contributions.items.map(i => i.id)).toEqual(first.contributions.items.map(i => i.id));
    expect(first.contributions.items.map(i => i.id)).toEqual(["c", "d", "a", "b", "e"]); // date desc, id asc, undated last
    expect(second.contributions.total).toBe(first.contributions.total);
    expect(first.contributions.total).toBe(80); // draft excluded, undated approved included all-time
    expect(contributionTotals(second.contributions.items, new Date("2026-03-15T12:00:00"), "month"))
      .toEqual(contributionTotals(first.contributions.items, new Date("2026-03-15T12:00:00"), "month"));
    expect(sortContributionsByDate(first.contributions.items).map(i => i.id))
      .toEqual(first.contributions.items.map(i => i.id));
  });
});

describe("Batch 18 · date truth vs week_key, undated honesty", () => {
  it("date authoritative, week_key only when absent, entry date never assigns", () => {
    expect(resolveContributionDate({ date: "2026-11-06", weekKey: "2026-09-27" }).date).toBe("2026-11-06");
    expect(resolveContributionDate({ date: null, weekKey: "2026-09-27" })).toEqual({ date: "2026-09-27", derivedFromWeek: true, derivedFromEntry: false });
    expect(resolveContributionDate({ date: null, weekKey: null, submittedAt: "2026-11-06T18:00:00Z" }).date).toBeNull();
    const result = normalize({
      manualContributions: { items: [
        { id: "undated", user_id: "u1", amount: 35, status: "approved", created_date: "2026-11-06T18:00:00Z" },
      ] },
    });
    const row = result.contributions.items[0];
    expect(row.date).toBeNull();
    expect(contributionInPeriod(row, new Date("2026-11-15T12:00:00"), "month")).toBe(false);
    expect(undatedContributions(result.contributions.items).map(i => i.id)).toEqual(["undated"]);
    expect(result.contributions.total).toBe(35); // all-time still counts it
  });
});

describe("Batch 18 · catch-up parity with web CatchUpTracker", () => {
  const items = normalize({
    manualContributions: { items: [
      // Before the earliest period start: never counted.
      { id: "a-before", user_id: "u-a", user_name: "Alex", amount: 500, status: "approved", date: "2025-12-28", week_key: "2025-12-28" },
      { id: "a-1", user_id: "u-a", user_name: "Alex", amount: 35, status: "approved", date: "2026-01-05", week_key: "2026-01-04" },
      { id: "a-2", user_id: "u-a", user_name: "Alex", amount: 35, status: "approved", date: "2026-01-12", week_key: "2026-01-11" },
      { id: "a-draft", user_id: "u-a", user_name: "Alex", amount: 70, status: "draft", date: "2026-01-19", week_key: "2026-01-18" },
      { id: "b-1", user_id: "u-b", user_name: "Blair", amount: 140, status: "approved", date: "2026-01-20", week_key: "2026-01-18" },
      { id: "ph-1", user_id: "placeholder-1", user_name: "Offline Member", amount: 126, status: "approved", date: "2026-01-20", week_key: "2026-01-18" },
    ] },
  }).contributions.items;
  // Weekly $35, Jan 4–31 2026: Sundays Jan 4/11/18/25 = 4 periods, $140 max.
  const weekly = [{ start_date: "2026-01-04", end_date: "2026-01-31", max_amount: 35, frequency: "weekly" }];

  it("expected vs actual per user_id, placeholders their own row, web status bands", () => {
    const rows = computeCatchUp(items, weekly, new Date("2026-02-15T12:00:00"));
    expect(rows.map(r => [r.userId, r.totalContributed, r.maxExpected, r.amount, r.status])).toEqual([
      ["u-b", 140, 140, 0, "ahead"],
      ["placeholder-1", 126, 140, 14, "on_track"], // exactly 90%
      ["u-a", 70, 140, 70, "behind"],
    ]);
  });

  it("monthly and quarterly period counting matches web", () => {
    const monthly = computeCatchUp(items, [{ start_date: "2026-01-15", end_date: "2026-03-10", max_amount: 100, frequency: "monthly" }], new Date("2026-04-01T12:00:00"));
    expect(monthly[0].maxExpected).toBe(300); // Jan+Feb+Mar
    const quarterly = computeCatchUp(items, [{ start_date: "2026-01-15", end_date: "2026-08-10", max_amount: 100, frequency: "quarterly" }], new Date("2026-09-01T12:00:00"));
    expect(quarterly[0].maxExpected).toBe(300); // Q1+Q2+Q3
  });

  it("config from settings JSON in the payload; absent config is honest empty", () => {
    const withConfig = normalize({
      manualContributions: { items: [
        { id: "a-1", user_id: "u-a", user_name: "Alex", amount: 35, status: "approved", date: "2026-01-05", week_key: "2026-01-04" },
      ] },
      settings: { catch_up_periods_json: JSON.stringify(weekly) },
    });
    expect(withConfig.contributions.catchUp).toEqual([
      expect.objectContaining({ userId: "u-a", amount: 105, maxExpected: 140, status: "behind" }),
    ]);
    const noConfig = normalize({
      manualContributions: { items: [
        { id: "a-1", user_id: "u-a", user_name: "Alex", amount: 35, status: "approved", date: "2026-01-05", week_key: "2026-01-04" },
      ] },
      catchUpAmounts: [{ id: "gap-1", userId: "u-a", catchUpAmount: 125, status: "due" }],
    });
    expect(noConfig.contributions.catchUp).toEqual([]);
    expect(parseCatchUpPeriods(null)).toEqual([]);
    expect(parseCatchUpPeriods("not json")).toEqual([]);
    expect(parseCatchUpPeriods({ settings: { catch_up_periods_json: JSON.stringify(weekly) } })).toHaveLength(1);
  });
});

describe("Batch 18 · snapshot protection for Club contributions", () => {
  const full = normalize({
    manualContributions: { items: Array.from({ length: 20 }, (_, i) => ({
      id: `m-${i}`, user_id: "u1", user_name: "Alex", amount: 10, status: "approved",
      date: "2026-03-02", week_key: "2026-03-01",
    })), hasMore: false, nextCursor: null },
  });
  it("partial/empty payload never overwrites verified fuller data", () => {
    const empty = normalize({ manualContributions: { items: [], hasMore: false, nextCursor: null } });
    expect(preserveVerifiedSnapshot(full, empty)).toBe(full);
    const partial = normalize({
      manualContributions: { items: Array.from({ length: 5 }, (_, i) => ({
        id: `m-${i}`, user_id: "u1", amount: 10, status: "approved", date: "2026-03-02", week_key: "2026-03-01",
      })), hasMore: true, nextCursor: "p2" },
    });
    expect(partial.contributions.historyMayBeIncomplete).toBe(true);
    expect(preserveVerifiedSnapshot(full, partial)).toBe(full);
    const shell = normalize({ section: "contributions" }); // records not loaded
    expect(preserveVerifiedSnapshot(full, shell)).toBe(full);
  });
  it("legitimate small changes and fuller payloads still land", () => {
    // Refund deletes one manual row: 19/20 rows, total down $10 — lands.
    const refunded = normalize({
      manualContributions: { items: Array.from({ length: 19 }, (_, i) => ({
        id: `m-${i}`, user_id: "u1", amount: 10, status: "approved", date: "2026-03-02", week_key: "2026-03-01",
      })), hasMore: false, nextCursor: null },
    });
    expect(preserveVerifiedSnapshot(full, refunded)).toBe(refunded);
    expect(preserveVerifiedSnapshot(refunded, full)).toBe(full);
    // A different Club is never guarded by this Club's snapshot.
    const other = normalizeClubData({ manualContributions: { items: [] } }, "club-2", "contributions");
    expect(preserveVerifiedSnapshot(full, other)).toBe(other);
  });
});

describe("Batch 18 · pagination degrades honestly", () => {
  it("dedupes manual rows by id across pages and keeps final hasMore", () => {
    const merged = mergeClubContributionPages(
      { manualContributions: { items: [{ id: "m1" }, { id: "m2" }], hasMore: true, nextCursor: "p2" } },
      [{ manualContributions: { items: [{ id: "m2" }, { id: "m3" }], hasMore: true, nextCursor: "p3" } }],
    );
    expect(merged.manualContributions.items.map((i: any) => i.id)).toEqual(["m1", "m2", "m3"]);
    expect(merged.manualContributions.hasMore).toBe(true);
    expect(merged.__historyMayBeIncomplete).toBe(true);
    const result = normalize(merged);
    expect(result.contributions.historyMayBeIncomplete).toBe(true);
  });

  it("repeated cursor stops paging and flags incomplete instead of flipping", async () => {
    const stuck = { manualContributions: { items: [{ id: "m1", user_id: "u1", amount: 10, status: "approved", date: "2026-03-02" }], hasMore: true, nextCursor: "same" } };
    const fetchNext = vi.fn(async () => stuck);
    const merged = await fetchAllClubContributionPages(stuck, fetchNext);
    expect(fetchNext).toHaveBeenCalledTimes(1);
    expect(merged.__historyMayBeIncomplete).toBe(true);
    const result = normalize(merged);
    expect(result.contributions.items).toHaveLength(1);
    expect(result.contributions.historyMayBeIncomplete).toBe(true);
    expect(result.contributions.total).toBe(10);
  });

  it("a page adding no new ids stops the loop (shared-cursor corruption)", async () => {
    const first = { manualContributions: { items: [{ id: "m1" }], hasMore: true, nextCursor: "c1" } };
    let call = 0;
    const fetchNext = vi.fn(async () => {
      call += 1;
      return { manualContributions: { items: [{ id: "m1" }], hasMore: true, nextCursor: `c${call + 1}` } };
    });
    const merged = await fetchAllClubContributionPages(first, fetchNext);
    expect(fetchNext).toHaveBeenCalledTimes(1);
    expect(merged.__historyMayBeIncomplete).toBe(true);
  });

  it("capped signal in the payload surfaces incomplete history", () => {
    const result = normalize({
      manualContributions: { items: [
        { id: "m1", user_id: "u1", amount: 10, status: "approved", date: "2026-03-02", week_key: "2026-03-01" },
      ], total: 450, hasMore: false, nextCursor: null },
    });
    expect(result.contributions.historyMayBeIncomplete).toBe(true);
  });
});

describe("Batch 18 · My view contributor user_id, fallback only without one", () => {
  const roster = [
    { id: "mem-derrick", userId: "u-derrick", name: "Derrick", email: "derrick@example.com" },
    { id: "mem-jaylon", userId: "u-jaylon", name: "Jaylon Ford", email: "jaylon@example.com" },
  ];
  const viewer = { id: "u-derrick", email: "derrick@example.com", name: "Derrick", membershipId: "mem-derrick" };
  it("signed-in id and membership id match; another contributor never matches", () => {
    expect(isOwnContribution({ userId: "u-derrick" }, viewer, roster)).toBe(true);
    expect(isOwnContribution({ userId: "mem-derrick" }, viewer, roster)).toBe(true);
    expect(isOwnContribution({ userId: "u-jaylon", memberName: "Derrick", memberEmail: "derrick@example.com" }, viewer, roster)).toBe(false);
    expect(isOwnContribution({ userId: "placeholder-1", memberName: "Derrick" }, viewer, roster)).toBe(false);
  });
  it("Batch 15 identity safety applies only when user_id is absent", () => {
    expect(isOwnContribution({ userId: null, memberEmail: "Derrick@Example.com" }, viewer, roster)).toBe(true);
    expect(isOwnContribution({ userId: null, memberName: "Derrick" }, viewer, roster)).toBe(true);
    expect(isOwnContribution({ userId: null, memberName: "Jaylon Ford" }, viewer, roster)).toBe(false);
    expect(isOwnContribution({ userId: null, memberEmail: "jaylon@example.com" }, viewer, roster)).toBe(false);
    expect(isOwnContribution({ userId: null }, viewer, roster)).toBe(false);
  });
  it("all-time my total from payload viewer id is the approved-manual sum", () => {
    const result = normalize({
      myUserId: "u-derrick", myTotalContributed: 9999, clubTotalContributed: 9999,
      manualContributions: { items: [
        { id: "m1", user_id: "u-derrick", amount: 20, status: "approved", date: "2026-03-02", week_key: "2026-03-01" },
        { id: "m2", user_id: "u-derrick", amount: 20, status: "draft", date: "2026-03-03", week_key: "2026-03-01" },
        { id: "m3", user_id: "u-jaylon", amount: 60, status: "approved", date: "2026-03-02", week_key: "2026-03-01" },
      ] },
    });
    expect(result.contributions.myTotal).toBe(20);
    expect(result.contributions.total).toBe(80);
    expect(result.contributions.ownershipPercent).toBe(25);
    expect(approvedContributionSum(result.contributions.items)).toBe(80);
  });
});
