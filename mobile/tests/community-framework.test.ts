import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {COMMUNITY_PLAN,communityAreas,communityQueryKey,communityRoute} from "../src/features/community/navigation";
import {dashboardEnvironmentAction} from "../src/navigation/dashboard";
describe("native Community framework",()=>{
 it("provides the four requested areas",()=>expect(communityAreas.map(x=>x.key)).toEqual(["home","network","coach","more"]));
 it("isolates navigation and cache state by real environment id",()=>{expect(communityRoute("community/a","network")).toBe("/environment/community/community%2Fa/network");expect(communityQueryKey("u1","one","overview")).not.toEqual(communityQueryKey("u1","two","overview"));});
 it("uses the requested plan presentation",()=>expect(COMMUNITY_PLAN).toEqual({monthlyPrice:99,memberAllowance:125}));
 it("opens the Community directory from the dashboard",()=>expect(dashboardEnvironmentAction("communities")).toEqual({type:"sheet",sheet:"communities"}));
 it("labels Communities web platform only on the dashboard with no TEST preview",()=>{const dashboard=readFileSync(resolve(process.cwd(),"app/(tabs)/index.tsx"),"utf8");expect(dashboard).toContain('label="COMMUNITIES"');expect(dashboard).toContain('hint="Bigger groups · on the web"');expect(dashboard).not.toContain("COMMUNITY_PREVIEW");expect(dashboard).not.toContain("Mobile framework preview");});
});
