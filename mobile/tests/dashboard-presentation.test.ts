import { describe, expect, it } from "vitest";
import { combineDashboardValues, dashboardCount, dashboardGreeting, formatDashboardCurrency } from "../src/presentation/dashboard";

describe("dashboard presentation", () => {
  it("formats backend values without recalculating them", () => {
    expect(formatDashboardCurrency(44706.88)).toBe("$44,706.88");
    expect(formatDashboardCurrency(undefined)).toBe("…");
  });

  it("does not turn unavailable dashboard data into authoritative zeroes", () => {
    expect(combineDashboardValues(undefined, undefined)).toBeUndefined();
    expect(combineDashboardValues(0, 0)).toBe(0);
    expect(combineDashboardValues(100, undefined)).toBeUndefined();
    expect(dashboardCount(undefined, 0, false)).toBeUndefined();
    expect(dashboardCount(undefined, 0, true)).toBe(0);
  });

  it("selects a local greeting without affecting backend values", () => {
    expect(dashboardGreeting(new Date(2026, 7, 29, 8))).toBe("Good morning");
    expect(dashboardGreeting(new Date(2026, 7, 29, 14))).toBe("Good afternoon");
    expect(dashboardGreeting(new Date(2026, 7, 29, 20))).toBe("Good evening");
  });
});
