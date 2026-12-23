import { describe, expect, it } from "vitest";
import { canEnterPlatformAdmin, visibleTabs } from "../src/auth/platform-access";

describe("native platform access", () => {
  it("shows exactly Dashboard and Social to every user, Super Admin included", () => {
    // Platform Admin is web-only (Derrick, Dec 23, 2026).
    expect(visibleTabs(true)).toEqual(["index", "social"]);
    expect(visibleTabs(false)).toEqual(["index", "social"]);
    expect(visibleTabs(undefined)).toEqual(["index", "social"]);
  });

  it("keeps the permission check itself fail-closed", () => {
    expect(canEnterPlatformAdmin(true)).toBe(true);
    expect(canEnterPlatformAdmin(false)).toBe(false);
    expect(canEnterPlatformAdmin(undefined)).toBe(false);
  });
});
