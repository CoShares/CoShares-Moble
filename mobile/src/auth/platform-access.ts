export const MEMBER_TABS = ["index", "social"] as const;
export const SUPER_ADMIN_TABS = ["index", "social", "admin"] as const;

export function visibleTabs(hasPlatformAdminPermission: boolean) {
  return hasPlatformAdminPermission ? SUPER_ADMIN_TABS : MEMBER_TABS;
}

export function canEnterPlatformAdmin(hasPlatformAdminPermission: boolean | undefined) {
  return hasPlatformAdminPermission === true;
}
