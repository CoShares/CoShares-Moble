export const MEMBER_TABS = ["index", "social"] as const;

// Platform Admin is web-only (Derrick, Dec 23, 2026): every user, Super
// Admin included, sees exactly Dashboard and Social in the mobile tab bar.
export function visibleTabs(_hasPlatformAdminPermission?: boolean) {
  return MEMBER_TABS;
}

export function canEnterPlatformAdmin(hasPlatformAdminPermission: boolean | undefined) {
  return hasPlatformAdminPermission === true;
}
