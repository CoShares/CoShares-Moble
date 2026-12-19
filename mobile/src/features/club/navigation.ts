import type { Capability } from "../../../contracts/v1";

export type ClubArea = "home" | "invest" | "coach" | "more";
export type ClubInvestSection = "portfolio" | "contributions" | "reports";

export const clubAreas: { key: ClubArea; label: string; glyph: string }[] = [
  { key: "home", label: "Home", glyph: "⌂" },
  { key: "invest", label: "Invest", glyph: "◇" },
  { key: "coach", label: "Coach", glyph: "✦" },
  { key: "more", label: "More", glyph: "•••" },
];

export const clubInvestSections: { key: ClubInvestSection; label: string }[] = [
  { key: "portfolio", label: "Portfolio" },
  { key: "contributions", label: "Contributions" },
  { key: "reports", label: "Reports" },
];

export function clubRoute(environmentId: string, area: ClubArea = "home") {
  const root = `/environment/club/${encodeURIComponent(environmentId)}`;
  return area === "home" ? root : `${root}/${area}`;
}

export function clubQueryKey(userId: string | undefined, environmentId: string, resource: string) {
  return ["v1", userId ?? "anonymous", "club", environmentId, resource] as const;
}

export function clubAccessSource(environmentId:string,bootstrapIds:string[],dashboardIds:string[]) {
  if(bootstrapIds.includes(environmentId))return "bootstrap" as const;
  if(dashboardIds.includes(environmentId))return "dashboard" as const;
  return null;
}

export function hasClubAdministration(role: string | undefined, capabilities: Capability[]) {
  const privilegedRole = /(^|[_\s-])(admin|owner|manager)([_\s-]|$)/i.test(role ?? "");
  return privilegedRole && capabilities.some(capability => capability.startsWith("write:") || capability.startsWith("launch:"));
}

export function isClubAdmin(role: string | undefined | null) {
  return /(^|[_\s-])(admin|owner)([_\s-]|$)/i.test(role ?? "");
}
