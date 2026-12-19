import { describe, expect, it } from "vitest";
import { canEnterPlatformAdmin, visibleTabs } from "../src/auth/platform-access";

describe("native platform access", () => {
  it("shows exactly three tabs to a server-authorized Super Admin", () => {
    expect(visibleTabs(true)).toEqual(["index", "social", "admin"]);
    expect(canEnterPlatformAdmin(true)).toBe(true);
  });

  it("shows exactly two tabs to a regular user and fails closed", () => {
    expect(visibleTabs(false)).toEqual(["index", "social"]);
    expect(canEnterPlatformAdmin(false)).toBe(false);
    expect(canEnterPlatformAdmin(undefined)).toBe(false);
  });
});
