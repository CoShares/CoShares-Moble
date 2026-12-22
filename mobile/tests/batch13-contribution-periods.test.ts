import { describe, expect, it, vi } from "vitest";
vi.mock("../src/adapters/base44/transport", () => ({ createAuthenticatedBase44Client: vi.fn() }));
vi.mock("@contracts/v1", () => import("../contracts/v1"));
import {
  contributionInPeriod,
  contributionTotals,
  dateKey,
  parseContributionDay,
  resolveContributionDate,
  undatedContributions,
} from "../src/features/club/contributions";
import { normalizeClubData } from "../src/adapters/base44/api";

// Batch 13 regression (Derrick Dec 21 11:26 PM screenshot): Club HAvOK
// My Contributions, Year 2026 → Selected Period "—", My records 0,
// "No records for this period", All-Time Ledger $7,080.00. Before
// Batch 12 the same screen showed 230 backdated records entered Nov 6.
//
// Root cause: the mobile LedgerEntry DTO for those rows carries neither
// a ledger `date` nor `week_key` — only the created/entry timestamp.
// Pre-Batch-12 the adapter fell back to created_date (all 230 read
// "For 2026-11-06"); Batch 12 removed that fallback, so every row
// resolved to a null date and period filtering dropped all 230 while
// the server all-time total kept counting them.

const YEAR_2026 = new Date("2026-06-15T12:00:00");

// 230 records summing to Derrick's $7,080.00 all-time total.
const AMOUNTS = [
  ...Array.from({ length: 180 }, () => 35),
  ...Array.from({ length: 30 }, () => 20),
  ...Array.from({ length: 20 }, () => 9),
];

// Every Sunday of 2026, starting Jan 4.
function sundaysOf2026(): string[] {
  const days: string[] = [];
  const cursor = new Date(2026, 0, 4, 12);
  while (cursor.getFullYear() === 2026) {
    days.push(dateKey(cursor));
    cursor.setDate(cursor.getDate() + 7);
  }
  return days;
}

describe("Batch 13 · Club contribution period-filter regression", () => {
  it("reproduces Derrick's shape: 230 entry-dated-only rows show in Year 2026, total $7,080", () => {
    // Exact regression payload shape: LedgerEntry rows whose only date
    // is the Nov 6 backdated-entry timestamp — no date, no week_key.
    const result = normalizeClubData({
      myTotalContributed: 7080,
      clubTotalContributed: 21676,
      ledgerEntries: {
        items: AMOUNTS.map((amount, index) => ({
          id: `entry-${index}`,
          userId: "u1",
          memberName: "Derrick Anderson",
          amount,
          status: "approved",
          created_date: "2026-11-06T18:00:00Z",
        })),
      },
    }, "club-havok", "contributions");

    expect(result.contributions.myTotal).toBe(7080); // all-time unchanged
    expect(result.contributions.items).toHaveLength(230);
    // Honest fallback: recorded day, flagged as entry date, never "For".
    expect(result.contributions.items[0]).toMatchObject({ date: "2026-11-06", dateIsEntryDate: true });

    const yearRows = result.contributions.items.filter(item => contributionInPeriod(item, YEAR_2026, "year"));
    expect(yearRows).toHaveLength(230);
    expect(yearRows.reduce((sum, item) => sum + item.amount, 0)).toBe(7080);
    expect(contributionTotals(result.contributions.items, YEAR_2026, "year"))
      .toEqual([{ userId: "u1", name: "Derrick Anderson", total: 7080, count: 230 }]);
    // Entry-dated rows land in their recorded month/week, nowhere else.
    expect(result.contributions.items.filter(item => contributionInPeriod(item, new Date("2026-11-15T12:00:00"), "month"))).toHaveLength(230);
    expect(result.contributions.items.filter(item => contributionInPeriod(item, new Date("2026-10-15T12:00:00"), "month"))).toHaveLength(0);
  });

  it("true week_keys spread 230 backdated records across 2026 weeks, months, and the year", () => {
    const sundays = sundaysOf2026();
    const result = normalizeClubData({
      myTotalContributed: 7080,
      ledgerEntries: {
        items: AMOUNTS.map((amount, index) => ({
          id: `entry-${index}`,
          userId: "u1",
          memberName: "Derrick Anderson",
          amount,
          status: "approved",
          date: "2026-11-06", // entry day returned as `date`, disagrees with week_key
          week_key: sundays[index % sundays.length],
          created_date: "2026-11-06T18:00:00Z",
        })),
      },
    }, "club-havok", "contributions");
    const items = result.contributions.items;
    expect(result.contributions.myTotal).toBe(7080);
    // Every record resolves to its true week (the Nov 1 week legitimately
    // contains the Nov 6 entry day, so those few keep the exact day).
    expect(items.every(item => !item.dateIsEntryDate)).toBe(true);
    expect(items.filter(item => item.dateDerivedFromWeek).length).toBeGreaterThan(200);

    const yearRows = items.filter(item => contributionInPeriod(item, YEAR_2026, "year"));
    expect(yearRows).toHaveLength(230);
    expect(yearRows.reduce((sum, item) => sum + item.amount, 0)).toBe(7080);

    // Month window subsets exactly the records whose week starts in it.
    const november = items.filter(item => contributionInPeriod(item, new Date("2026-11-15T12:00:00"), "month"));
    const expectedNovember = items.filter(item => item.date?.startsWith("2026-11"));
    expect(november.map(item => item.id).sort()).toEqual(expectedNovember.map(item => item.id).sort());
    expect(november.length).toBeGreaterThan(0);
    expect(november.length).toBeLessThan(230);
    expect(november.reduce((sum, item) => sum + item.amount, 0))
      .toBe(expectedNovember.reduce((sum, item) => sum + item.amount, 0));

    // Week window subsets exactly one Sunday week.
    const weekAnchor = new Date("2026-10-14T12:00:00"); // Wednesday
    const week = items.filter(item => contributionInPeriod(item, weekAnchor, "week"));
    const expectedWeek = items.filter(item => item.date === "2026-10-11");
    expect(week.map(item => item.id).sort()).toEqual(expectedWeek.map(item => item.id).sort());
    expect(week.length).toBeGreaterThan(0);
  });

  it("year boundaries: late-December weeks and entry dates stay in their own year", () => {
    expect(contributionInPeriod({ date: null, weekKey: "2025-12-28" }, YEAR_2026, "year")).toBe(false);
    expect(contributionInPeriod({ date: null, weekKey: "2026-12-27" }, YEAR_2026, "year")).toBe(true);
    expect(contributionInPeriod({ date: null, weekKey: null, submittedAt: "2027-01-01T05:00:00Z" }, YEAR_2026, "year")).toBe(false);
    expect(contributionInPeriod({ date: "2026-01-01", weekKey: null }, YEAR_2026, "year")).toBe(true);
    expect(contributionInPeriod({ date: "2026-12-31", weekKey: null }, YEAR_2026, "year")).toBe(true);
  });

  it("parses every week_key/date format the ledger has used, rejects impossible days", () => {
    expect(parseContributionDay("2026-09-27")).toBe("2026-09-27");
    expect(parseContributionDay("2026-09-27T04:00:00.000Z")).toBe("2026-09-27");
    expect(parseContributionDay("2026/09/27")).toBe("2026-09-27");
    expect(parseContributionDay("09/27/2026")).toBe("2026-09-27");
    expect(parseContributionDay("09-27-2026")).toBe("2026-09-27");
    // ISO week 40 of 2026 starts Mon Sep 28; Sunday week_key is Sep 27.
    expect(parseContributionDay("2026-W40")).toBe("2026-09-27");
    expect(parseContributionDay(Date.UTC(2026, 8, 27, 12))).toBe("2026-09-27");
    expect(parseContributionDay("2026-02-30")).toBeNull();
    expect(parseContributionDay("not-a-date")).toBeNull();
    expect(parseContributionDay(null)).toBeNull();
    // Week-only record in ISO-week format resolves into its period.
    expect(resolveContributionDate({ date: null, weekKey: "2026-W40" }))
      .toEqual({ date: "2026-09-27", derivedFromWeek: true, derivedFromEntry: false });
  });

  it("adapter reads week_start and skips a garbage date alias for a valid one", () => {
    const result = normalizeClubData({
      ledgerEntries: {
        items: [
          { id: "a", userId: "u1", amount: 35, status: "approved", week_start: "2026-09-27", created_date: "2026-11-06T18:00:00Z" },
          { id: "b", userId: "u1", amount: 35, status: "approved", contribution_date: "pending", date: "2026-10-14", created_date: "2026-11-06T18:00:00Z" },
        ],
      },
    }, "club-havok", "contributions");
    expect(result.contributions.items[0]).toMatchObject({ date: "2026-09-27", dateDerivedFromWeek: true, dateIsEntryDate: false });
    expect(result.contributions.items[1]).toMatchObject({ date: "2026-10-14", dateIsEntryDate: false });
  });

  it("a record with no usable date anywhere surfaces as undated, never silently dropped", () => {
    const items = [
      { id: "dated", userId: "u1", amount: 35, status: "approved", date: "2026-10-14", weekKey: "2026-10-11", submittedAt: "2026-11-06T18:00:00Z" },
      { id: "undated", userId: "u1", amount: 35, status: "approved", date: null, weekKey: null, submittedAt: null },
    ] as never[];
    expect(resolveContributionDate(items[1] as never)).toEqual({ date: null, derivedFromWeek: false, derivedFromEntry: false });
    // Not forced into any period total…
    expect(contributionInPeriod(items[1] as never, YEAR_2026, "year")).toBe(false);
    // …but My Contributions renders it in the honest "Date unavailable"
    // section (undatedContributions), so it never vanishes while the
    // all-time ledger total counts it.
    expect(undatedContributions(items as never[]).map((item: { id: string }) => item.id)).toEqual(["undated"]);
  });
});
