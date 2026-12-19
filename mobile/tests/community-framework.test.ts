import {describe,expect,it} from "vitest";
import {COMMUNITY_PLAN,COMMUNITY_PREVIEW,communityAreas,communityQueryKey,communityRoute,isCommunityPreview} from "../src/features/community/navigation";
import {dashboardEnvironmentAction} from "../src/navigation/dashboard";
describe("native Community framework",()=>{
 it("provides the four requested areas",()=>expect(communityAreas.map(x=>x.key)).toEqual(["home","network","coach","more"]));
 it("isolates navigation and cache state by real environment id",()=>{expect(communityRoute("community/a","network")).toBe("/environment/community/community%2Fa/network");expect(communityQueryKey("u1","one","overview")).not.toEqual(communityQueryKey("u1","two","overview"));});
 it("uses the requested plan presentation",()=>expect(COMMUNITY_PLAN).toEqual({monthlyPrice:99,memberAllowance:125}));
 it("opens the Community directory from the dashboard",()=>expect(dashboardEnvironmentAction("communities")).toEqual({type:"sheet",sheet:"communities"}));
 it("provides an isolated TEST preview",()=>{expect(COMMUNITY_PREVIEW.displayName).toBe("TEST");expect(isCommunityPreview(COMMUNITY_PREVIEW.id)).toBe(true);expect(isCommunityPreview("real-id")).toBe(false);});
});
