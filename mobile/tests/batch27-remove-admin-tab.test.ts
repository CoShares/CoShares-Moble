import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { visibleTabs } from "../src/auth/platform-access";

// Batch 27 (Derrick, Dec 23, 2026): Platform Admin is web-only. Every user
// sees Dashboard and Social, centered with no gap where Admin used to be.
const layout = readFileSync(resolve(process.cwd(), "app/(tabs)/_layout.tsx"), "utf8");

describe("Batch 27: no Platform Admin tab", () => {
  it("exactly two titled tabs: Dashboard and Social", () => {
    const titles = [...layout.matchAll(/title: "([^"]+)"/g)].map(m => m[1]);
    expect(titles).toEqual(["Dashboard", "Social"]);
    expect(visibleTabs(true)).toEqual(["index", "social"]);
    expect(visibleTabs(false)).toEqual(["index", "social"]);
  });

  it("admin route reserves no tab-bar space and no access check gates the bar", () => {
    expect(layout).toContain('<Tabs.Screen name="admin" options={{ href: null }} />');
    expect(layout).not.toContain("tabBarButton");
    expect(layout).not.toContain("platformAccess");
    expect(layout).not.toContain("canEnterPlatformAdmin");
    expect(layout).not.toContain('name="admin" {...props}');
  });

  it("the two tabs split the bar evenly, centered with no gap", () => {
    // href:null removes admin/settings items from the bar entirely; the two
    // visible items flex equally across the full width.
    expect(layout).toContain('<Tabs.Screen name="settings" options={{ href: null }} />');
    expect(layout).toMatch(/tabItem: \{ flex: 1,/);
  });
});
