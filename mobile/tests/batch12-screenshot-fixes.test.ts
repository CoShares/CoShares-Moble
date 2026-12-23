import { describe, expect, it, vi } from "vitest";
import { showErrorBanner } from "../src/query/banner";
import { BACKGROUND_REFRESH_THRESHOLD_MS, lifecycleDecision } from "../src/query/lifecycle";
import { formatDay, formatTimestamp } from "../src/presentation/dates";
import { brokerageStartKey, startBrokerageWithRetry } from "../src/services/connect-retry";
import {
  contributionInPeriod,
  contributionTotals,
  resolveContributionDate,
  sortContributionsByDate,
  stripeContributionFee,
} from "../src/features/club/contributions";

// Batch 12 — Derrick's six Dec 21, 9:03 PM ET device screenshots.

describe("1/2 · failed refresh never banners over verified data", () => {
  it("hides the banner when data is on screen, even in error state", () => {
    expect(showErrorBanner({ isError: true, data: { balance: 38661.17 } })).toBe(false);
    expect(showErrorBanner({ isError: true, data: [] })).toBe(false);
    expect(showErrorBanner({ isError: true, data: 0 })).toBe(false);
  });
  it("shows the banner only when there is no verified data to show", () => {
    expect(showErrorBanner({ isError: true, data: undefined })).toBe(true);
    expect(showErrorBanner({ isError: true, data: null })).toBe(true);
    expect(showErrorBanner({ isError: false, data: undefined })).toBe(false);
  });
});

describe("2 · raw ISO timestamps render human", () => {
  it("formats the screenshot timestamp", () => {
    const label = formatTimestamp("2026-12-21T14:34:22.075Z");
    expect(label).toMatch(/^Dec 21, 2026 · \d{1,2}:\d{2} [AP]M$/);
    expect(label).not.toContain("T14:");
  });
  it("returns null for missing or invalid values instead of raw text", () => {
    expect(formatTimestamp(null)).toBeNull();
    expect(formatTimestamp("not-a-date")).toBeNull();
    expect(formatDay("2026-11-06")).toMatch(/Nov 6, 2026/);
  });
});

describe("6 · screenshot (inactive) never reloads the app", () => {
  it("inactive is a no-op: stays focused, no refresh", () => {
    expect(lifecycleDecision("active", "inactive", null, 1000)).toEqual({
      focused: true, returnedFromBackground: false, shouldRefresh: false,
    });
    expect(lifecycleDecision("inactive", "active", null, 2000)).toEqual({
      focused: true, returnedFromBackground: false, shouldRefresh: false,
    });
  });
  it("true background unfocuses; short return does not refresh-storm", () => {
    expect(lifecycleDecision("active", "background", null, 1000).focused).toBe(false);
    const back = lifecycleDecision("background", "active", 1000, 1000 + BACKGROUND_REFRESH_THRESHOLD_MS - 1);
    expect(back.returnedFromBackground).toBe(true);
    expect(back.shouldRefresh).toBe(false);
  });
  it("long background return refreshes in place", () => {
    const back = lifecycleDecision("background", "active", 1000, 1000 + BACKGROUND_REFRESH_THRESHOLD_MS);
    expect(back.shouldRefresh).toBe(true);
    expect(back.focused).toBe(true);
  });
});

describe("3 · brokerage Connect first tap", () => {
  it("auto-retries once on transient failure with the same idempotency key", async () => {
    const keys: string[] = [];
    const start = vi.fn(async (key: string) => {
      keys.push(key);
      return keys.length === 1
        ? { success: false, error: "Connection unavailable" }
        : { success: true, redirectUrl: "https://connect.example.test" };
    });
    const key = brokerageStartKey("solo", "snaptrade", "123");
    const result = await startBrokerageWithRetry(start, key, async () => {});
    expect(result.success).toBe(true);
    expect(keys).toEqual([key, key]); // one session, retried — never two
  });
  it("retries a thrown transient error once", async () => {
    let calls = 0;
    const start = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new Error("network request failed");
      return { success: true, redirectUrl: "https://connect.example.test" };
    });
    await expect(startBrokerageWithRetry(start, "k", async () => {})).resolves.toMatchObject({ success: true });
    expect(calls).toBe(2);
  });
  it("never retries permanent failures (eligibility/verification)", async () => {
    const start = vi.fn(async () => ({ success: false, error: "Not eligible — verification required" }));
    await expect(startBrokerageWithRetry(start, "k", async () => {})).rejects.toThrow(/verification required/i);
    expect(start).toHaveBeenCalledTimes(1);
  });
  it("surfaces the second failure honestly", async () => {
    const start = vi.fn(async () => ({ success: false, error: "still down" }));
    await expect(startBrokerageWithRetry(start, "k", async () => {})).rejects.toThrow("still down");
    expect(start).toHaveBeenCalledTimes(2);
  });
});

describe("5 · contribution date authoritative, week_key only when date absent (Batch 18)", () => {
  // Web rule (Derrick Dec 22, mirror web exactly): the manual row's date
  // is the day the contribution is FOR and wins over a disagreeing
  // week_key; week_key is used only when date is absent; the entry date
  // never assigns a period.
  const rows = [
    { id: "1", userId: "u1", amount: 35, status: "approved", date: "2026-11-06", weekKey: "2026-09-27" },
    { id: "2", userId: "u1", amount: 35, status: "approved", date: "2026-11-06", weekKey: "2026-10-04" },
    { id: "3", userId: "u1", amount: 35, status: "approved", date: "2026-10-14", weekKey: "2026-10-11" },
    { id: "4", userId: "u1", amount: 35, status: "approved", date: null, weekKey: "2026-10-18" }, // week only
    { id: "5", userId: "u1", amount: 35, status: "approved", date: "2026-11-04", weekKey: "2026-11-01" },
  ];
  it("trusts the contribution date; week_key fills in only without one", () => {
    expect(resolveContributionDate(rows[0])).toEqual({ date: "2026-11-06", derivedFromWeek: false, derivedFromEntry: false });
    expect(resolveContributionDate(rows[2])).toEqual({ date: "2026-10-14", derivedFromWeek: false, derivedFromEntry: false });
    expect(resolveContributionDate(rows[3])).toEqual({ date: "2026-10-18", derivedFromWeek: true, derivedFromEntry: false });
    expect(resolveContributionDate({ date: null, weekKey: null })).toEqual({ date: null, derivedFromWeek: false, derivedFromEntry: false });
  });
  it("groups and totals by contribution date, approved rows only", () => {
    const october = rows.filter(item => contributionInPeriod(item, new Date("2026-10-15T12:00:00"), "month"));
    expect(october.map(item => item.id).sort()).toEqual(["3", "4"]);
    expect(october.reduce((sum, item) => sum + item.amount, 0)).toBe(70);
    const november = rows.filter(item => contributionInPeriod(item, new Date("2026-11-15T12:00:00"), "month"));
    expect(november.map(item => item.id).sort()).toEqual(["1", "2", "5"]);
    const week = contributionTotals(rows as never, new Date("2026-10-11T12:00:00"), "week");
    expect(week).toEqual([{ userId: "u1", name: "Member record unavailable", total: 35, count: 1 }]);
  });
  it("sorts newest contribution first, id ascending on ties", () => {
    expect(sortContributionsByDate(rows).map(item => item.id)).toEqual(["1", "2", "5", "4", "3"]);
  });
});

describe("4 · Stripe contribution fee matches web", () => {
  it("adds 2.9% + $0.30 so the Club receives the full amount", () => {
    expect(stripeContributionFee(35)).toBe(1.32);
    expect(stripeContributionFee(100)).toBe(3.2);
    expect(stripeContributionFee(0)).toBe(0);
  });
});
