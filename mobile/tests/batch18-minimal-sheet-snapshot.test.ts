import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { clampSheetDrag, sheetDismissAllowed, shouldDismissSheet } from "../src/components/sheet/sheet-logic";
import { preserveVerifiedSnapshot } from "../src/query/snapshots";

// Batch 18 minimal (Derrick Dec 22, 2026): sheet/keyboard, snapshot
// protection, dead-button honesty only. Reporting, creation, charts,
// and load rework from the parked 18-25 combined batch are NOT here.
const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

describe("Batch 18 minimal · shared sheet", () => {
  it("dismisses on distance or flick, springs back otherwise, holds when busy", () => {
    expect(clampSheetDrag(-40)).toBe(0);
    expect(shouldDismissSheet(90, 0)).toBe(true);
    expect(shouldDismissSheet(40, 1.2)).toBe(true);
    expect(shouldDismissSheet(40, 0.2)).toBe(false);
    expect(shouldDismissSheet(200, 2, false)).toBe(false);
    expect(sheetDismissAllowed(false)).toBe(false);
  });
  it("keeps keyboard avoidance inside the modal, same plane as the input", () => {
    const sheet = read("src/components/sheet/CoSharesSheet.tsx");
    expect(sheet.indexOf("<Modal")).toBeLessThan(sheet.indexOf("<KeyboardAvoidingView"));
    expect(sheet).toContain("PanResponder");
    expect(sheet).toContain("InputAccessoryView");
    const contributions = read("app/environment/club/[environmentId]/contributions/[view].tsx");
    expect(contributions).toContain("<CoSharesSheet");
    expect(contributions.match(/keyboardDoneProps/g)?.length).toBeGreaterThanOrEqual(2);
    expect(read("src/components/social/SocialEditorialFeed.tsx")).toContain("<CoSharesSheet");
    expect(read("src/components/dashboard/EnvironmentDirectorySheet.tsx")).toContain("<CoSharesSheet");
  });
});

describe("Batch 18 minimal · snapshot protection", () => {
  const verified = { club: { id: "club-1" }, contributions: { recordsLoaded: true, historyMayBeIncomplete: false, total: 7080, items: Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, amount: 354, status: "approved" })) } };
  it("never lets an empty or partial Club payload overwrite verified data", () => {
    expect(preserveVerifiedSnapshot(verified, { club: { id: "club-1" }, contributions: { recordsLoaded: false, items: [] } })).toBe(verified);
    expect(preserveVerifiedSnapshot(verified, { club: { id: "club-1" }, contributions: { recordsLoaded: true, total: 100, items: [{ id: "m0", amount: 100, status: "approved" }] } })).toBe(verified);
    expect(preserveVerifiedSnapshot(verified, {})).toBe(verified);
  });
  it("lets equal or fuller payloads land, and other Clubs replace freely", () => {
    const fuller = { club: { id: "club-1" }, contributions: { recordsLoaded: true, total: 7100, items: [...verified.contributions.items, { id: "m20", amount: 20, status: "approved" }] } };
    expect(preserveVerifiedSnapshot(verified, fuller)).toBe(fuller);
    const other = { club: { id: "club-2" }, contributions: { recordsLoaded: true, total: 0, items: [] } };
    expect(preserveVerifiedSnapshot(verified, other)).toBe(other);
  });
});

describe("Batch 18 minimal · no dead creation buttons", () => {
  it("routes Start a club / Create a circle to the website, no later-phase copy", () => {
    const sheet = read("src/components/dashboard/EnvironmentDirectorySheet.tsx");
    expect(sheet).not.toContain("later phase");
    expect(sheet).toContain("Start a club on web");
    expect(sheet).toContain("Create a circle on web");
    expect(sheet).toContain('Linking.openURL("https://co-shares.com")');
  });
});
