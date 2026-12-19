import { describe, expect, it } from "vitest";
import { dashboardEnvironmentAction, dashboardEnvironmentRoute } from "../src/navigation/dashboard";

describe("dashboard placeholder navigation", () => {
  it("routes each environment entry to its own native view", () => {
    expect(dashboardEnvironmentRoute("clubs")).toBe("/explore/clubs");
    expect(dashboardEnvironmentRoute("circles")).toBe("/explore/circles");
    expect(dashboardEnvironmentRoute("solo")).toBe("/solo");
  });

  it("opens directories before Club and Circle environments while Solo remains direct", () => {
    expect(dashboardEnvironmentAction("clubs")).toEqual({ type: "sheet", sheet: "clubs" });
    expect(dashboardEnvironmentAction("circles")).toEqual({ type: "sheet", sheet: "circles" });
    expect(dashboardEnvironmentAction("solo")).toEqual({ type: "route", route: "/solo" });
  });
});
