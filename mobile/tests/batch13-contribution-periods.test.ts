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
// Batch 18 supersedes the Batch 13 entry-date fallback (Derrick Dec 22,
// mirror web exactly): ManualContribution is the one record set, its
// date is authoritative, week_key fills in only without a date, the
// entry timestamp never assigns a period, LedgerEntry rows never enter
// records, and all-time totals are the approved-manual sum. A payload
// with only LedgerEntry rows therefore shows no records and an honest
// incomplete-history flag instead of invented entry-date periods.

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
  it("ledger-only payload: no invented records, incomplete history flagged", () => {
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
    expect(result.contributions.items).toHaveLength(0);
    expect(result.contributions.total).toBeNull(); // never the server LedgerEntry sum
    expect(result.contributions.myTotal).toBeNull();
    expect(result.contributions.recordsLoaded).toBe(false);
    expect(result.contributions.historyMayBeIncomplete).toBe(true);
  });

  it("230 approved manual rows spread across 2026 by their contribution dates, $7,080", () => {
    const sundays = sundaysOf2026();
    const result = normalizeClubData({
      myTotalContributed: 999999, // server LedgerEntry sum: ignored
      clubTotalContributed: 999999,
      manualContributions: {
        items: AMOUNTS.map((amount, index) => {
          const week = sundays[index % sundays.length];
          const day = new Date(`${week}T12:00:00`);
          day.setDate(day.getDate() + (index % 7));
          return {
            id: `manual-${index}`,
            user_id: "u1",
            user_name: "Derrick Anderson",
            amount,
            status: "approved",
            date: day.getFullYear() === 2026 ? dateKey(day) : week,
            week_key: week,
            created_date: "2026-11-06T18:00:00Z", // entered Nov 6, FOR spread days
          };
        }),
      },
    }, "club-havok", "contributions");
    const items = result.contributions.items;
    expect(items).toHaveLength(230);
    expect(result.contributions.total).toBe(7080); // approved-manual sum
    expect(items.every(item => !item.dateIsEntryDate && item.approved)).toBe(true);
    const yearRows = items.filter(item => contributionInPeriod(item, YEAR_2026, "year"));
    expect(yearRows).toHaveLength(230);
    expect(contributionTotals(items, YEAR_2026, "year"))
      .toEqual([{ userId: "u1", name: "Derrick Anderson", total: 7080, count: 230 }]);
    const months = new Set(items.map(item => String(item.date).slice(0, 7)));
    expect(months.size).toBeGreaterThan(6);
    // Deterministic order: date descending, id ascending on ties, and a
    // shuffled reload of the same data yields identical order/totals.
    const shuffled = normalizeClubData({
      manualContributions: { items: [...items].reverse().map(item => ({
        id: item.id, user_id: item.userId, user_name: item.memberName, amount: item.amount,
        status: item.status, date: item.date, week_key: item.weekKey,
      })) },
    }, "club-havok", "contributions");
    expect(shuffled.contributions.items.map(item => item.id)).toEqual(items.map(item => item.id));
    expect(shuffled.contributions.total).toBe(7080);
  });

  it("date wins over a disagreeing week_key; week-only rows use their week", () => {
    const result = normalizeClubData({
      manualContributions: { items: [
        { id: "dated", user_id: "u1", amount: 35, status: "approved", date: "2026-11-06", week_key: "2026-09-27", created_date: "2026-11-06T18:00:00Z" },
        { id: "week-only", user_id: "u1", amount: 35, status: "approved", week_key: "2026-09-27", created_date: "2026-11-06T18:00:00Z" },
        { id: "undated", user_id: "u1", amount: 35, status: "approved", created_date: "2026-11-06T18:00:00Z" },
      ] },
    }, "club-havok", "contributions");
    const byId = Object.fromEntries(result.contributions.items.map(item => [item.id, item]));
    expect(byId.dated.date).toBe("2026-11-06");
    expect(byId["week-only"]).toMatchObject({ date: "2026-09-27", dateDerivedFromWeek: true });
    expect(byId.undated.date).toBeNull();
    // Undated approved row counts all-time, never in a period.
    expect(result.contributions.total).toBe(105);
    expect(contributionInPeriod(byId.undated, YEAR_2026, "year")).toBe(false);
    expect(undatedContributions(result.contributions.items).map(item => item.id)).toEqual(["undated"]);
  });

  it("year boundaries: late-December weeks and entry dates stay in their own year", () => {
    expect(contributionInPeriod({ date: null, weekKey: "2025-12-28" }, YEAR_2026, "year")).toBe(false);
    expect(contributionInPeriod({ date: null, weekKey: "2026-12-27" }, YEAR_2026, "year")).toBe(true);
    // Entry/submitted timestamps never assign a period, even inside it.
    expect(contributionInPeriod({ date: null, weekKey: null, dateIsEntryDate: true }, YEAR_2026, "year")).toBe(false);
    expect(resolveContributionDate({ date: "2026-11-06", weekKey: null, submittedAt: "2026-11-06T18:00:00Z", dateIsEntryDate: true }).date).toBeNull();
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
      manualContributions: {
        items: [
          { id: "a", userId: "u1", amount: 35, status: "approved", week_start: "2026-09-27", created_date: "2026-11-06T18:00:00Z" },
          { id: "b", userId: "u1", amount: 35, status: "approved", contribution_date: "pending", date: "2026-10-14", created_date: "2026-11-06T18:00:00Z" },
        ],
      },
    }, "club-havok", "contributions");
    expect(result.contributions.items.find(item => item.id === "a")).toMatchObject({ date: "2026-09-27", dateDerivedFromWeek: true, dateIsEntryDate: false });
    expect(result.contributions.items.find(item => item.id === "b")).toMatchObject({ date: "2026-10-14", dateIsEntryDate: false });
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
