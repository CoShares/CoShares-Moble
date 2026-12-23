import {describe,expect,it} from "vitest";
import {dashboardEnvironmentAction} from "../src/navigation/dashboard";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {ORGANIZATION_PLAN,organizationAreas,organizationQueryKey,organizationRoute} from "../src/features/organization/navigation";
describe("native Organization framework",()=>{
 it("contains Home, Network, AI Coach, and More",()=>expect(organizationAreas.map(x=>x.key)).toEqual(["home","network","coach","more"]));
 it("isolates routes and cache keys",()=>{expect(organizationRoute("org/a","network")).toBe("/environment/organization/org%2Fa/network");expect(organizationQueryKey("u","a","overview")).not.toEqual(organizationQueryKey("u","b","overview"));});
 it("uses the approved plan",()=>expect(ORGANIZATION_PLAN).toEqual({monthlyPrice:179,memberAllowance:250}));
 it("opens the Organization directory",()=>expect(dashboardEnvironmentAction("organizations")).toEqual({type:"sheet",sheet:"organizations"}));
 it("labels Organizations web platform only on the dashboard with no TEST preview",()=>{const dashboard=readFileSync(resolve(process.cwd(),"app/(tabs)/index.tsx"),"utf8");expect(dashboard).toContain('label="ORGANIZATIONS"');expect(dashboard).toContain('hint="Networks · on the web"');expect(dashboard).toContain("WebOnlySheet");expect(dashboard).not.toContain("ORGANIZATION_PREVIEW");expect(dashboard).not.toContain("Mobile framework preview");});
});
