import {describe,expect,it} from "vitest";
import {dashboardEnvironmentAction} from "../src/navigation/dashboard";
import {ORGANIZATION_PLAN,ORGANIZATION_PREVIEW,isOrganizationPreview,organizationAreas,organizationQueryKey,organizationRoute} from "../src/features/organization/navigation";
describe("native Organization framework",()=>{
 it("contains Home, Network, AI Coach, and More",()=>expect(organizationAreas.map(x=>x.key)).toEqual(["home","network","coach","more"]));
 it("isolates routes and cache keys",()=>{expect(organizationRoute("org/a","network")).toBe("/environment/organization/org%2Fa/network");expect(organizationQueryKey("u","a","overview")).not.toEqual(organizationQueryKey("u","b","overview"));});
 it("uses the approved plan",()=>expect(ORGANIZATION_PLAN).toEqual({monthlyPrice:179,memberAllowance:250}));
 it("opens the Organization directory",()=>expect(dashboardEnvironmentAction("organizations")).toEqual({type:"sheet",sheet:"organizations"}));
 it("provides an isolated TEST preview",()=>{expect(ORGANIZATION_PREVIEW.displayName).toBe("TEST");expect(isOrganizationPreview(ORGANIZATION_PREVIEW.id)).toBe(true);expect(isOrganizationPreview("real-id")).toBe(false);});
});
