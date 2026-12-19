export const dashboardEnvironmentRoutes = {
  clubs: "/explore/clubs",
  circles: "/explore/circles",
  solo: "/solo",
  communities: "/environment/community",
  organizations: "/environment/organization",
} as const;

export type DashboardEnvironment = keyof typeof dashboardEnvironmentRoutes;
export type DashboardSheet = "total-value" | "network" | "clubs" | "circles" | "communities" | "organizations";

export function dashboardEnvironmentRoute(destination: DashboardEnvironment) {
  return dashboardEnvironmentRoutes[destination];
}

export function dashboardEnvironmentAction(destination: DashboardEnvironment) {
  if (destination === "solo") return { type: "route" as const, route: dashboardEnvironmentRoute(destination) };
  return { type: "sheet" as const, sheet: destination };
}
