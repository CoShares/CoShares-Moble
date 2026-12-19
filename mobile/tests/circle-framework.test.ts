import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {circleAccessSource,circleAreas,circleInvestSections,circleQueryKey,circleRoute,hasCircleReportingAccess,isCircleCoachEligible} from "../src/features/circle/navigation";

describe("native Circle framework",()=>{
 it("uses the real Circle ID for every native area",()=>{
  expect(circleRoute("circle/alpha")).toBe("/environment/circle/circle%2Falpha");
  expect(circleRoute("circle-2","invest")).toBe("/environment/circle/circle-2/invest");
  expect(circleAreas.map(item=>item.key)).toEqual(["home","invest","coach","more"]);
 });
 it("keeps Ideas in Feed and uses Portfolio Hub plus Reports in Invest",()=>expect(circleInvestSections.map(item=>item.key)).toEqual(["portfolio","reports"]));
 it("isolates caches by user and Circle",()=>{
  expect(circleQueryKey("u1","c1","portfolio")).not.toEqual(circleQueryKey("u1","c2","portfolio"));
  expect(circleQueryKey("u1","c1","portfolio")).not.toEqual(circleQueryKey("u2","c1","portfolio"));
 });
 it("accepts either authenticated membership source but not another Circle",()=>{
  expect(circleAccessSource("c1",["c1"],[])).toBe("bootstrap");
  expect(circleAccessSource("c1",[],["c1"])).toBe("dashboard");
  expect(circleAccessSource("c2",["c1"],["c3"])).toBeNull();
 });
 it("restricts Reports and Coach to Premium Circle admins and co-leaders",()=>{
  expect(isCircleCoachEligible("admin","free")).toBe(false);
  expect(isCircleCoachEligible("member","premium")).toBe(false);
  expect(isCircleCoachEligible("admin","premium")).toBe(true);
  expect(hasCircleReportingAccess("co_leader","premium")).toBe(true);
  expect(hasCircleReportingAccess("co-leader","premium")).toBe(true);
  expect(hasCircleReportingAccess("manager","premium")).toBe(false);
  expect(hasCircleReportingAccess("admin","elite")).toBe(false);
 });
 it("preserves the existing Circle directory as the launcher",()=>{
  const source=readFileSync(resolve(process.cwd(),"app/(tabs)/index.tsx"),"utf8");
  expect(source).toContain("/environment/circle/${encodeURIComponent(item.id)}");
  expect(source).not.toContain('destination: "circles", selection: item.displayName');
 });
 it("does not access Base44 entities directly",()=>{
  for(const path of ["src/components/circle/CircleWorkspace.tsx","src/components/circle/CircleCommunityScreen.tsx","src/features/circle/useCircleEnvironment.ts"]){const source=readFileSync(resolve(process.cwd(),path),"utf8");expect(source).not.toMatch(/base44\.entities|createAuthenticatedBase44Client/);}
 });
 it("replaces recent activity with Feed, Tasks, and Meetings navigation",()=>{const source=readFileSync(resolve(process.cwd(),"src/components/circle/CircleWorkspace.tsx"),"utf8");expect(source).toContain('title="Feed"');expect(source).toContain('title="Tasks"');expect(source).toContain('title="Meetings"');expect(source).not.toContain('title="Recent Circle activity"');});
 it("hides restricted tabs, gates restricted reads, and reauthorizes sensitive actions",()=>{const shell=readFileSync(resolve(process.cwd(),"src/components/circle/CircleShell.tsx"),"utf8"),environment=readFileSync(resolve(process.cwd(),"src/features/circle/useCircleEnvironment.ts"),"utf8"),studio=readFileSync(resolve(process.cwd(),"src/components/circle/CircleReportStudio.tsx"),"utf8"),workspace=readFileSync(resolve(process.cwd(),"src/components/circle/CircleWorkspace.tsx"),"utf8"),coach=readFileSync(resolve(process.cwd(),"src/components/circle/CircleCoach.tsx"),"utf8");expect(shell).toContain('item.key!=="coach"');expect(workspace).toContain('item.key!=="reports"');expect(environment).toContain("enabled:restricted");expect(studio.match(/await authorize\(\)/g)?.length).toBeGreaterThanOrEqual(1);expect(studio).toContain('authorize().then(()=>exportPdf(report))');expect(coach).toContain("await authorize();return aiService.submitCirclePrompt");});
 it("keeps ordinary settings available to Free Circle admins",()=>{const environment=readFileSync(resolve(process.cwd(),"src/features/circle/useCircleEnvironment.ts"),"utf8");expect(environment).toContain('enabled:enabled&&liveOverview.data?.isAdmin===true');expect(environment).not.toContain('enabled:restricted&&liveOverview.data?.isAdmin===true');});
 it("makes comparison the Premium dashboard hero with the admin-set server mode",()=>{const workspace=readFileSync(resolve(process.cwd(),"src/components/circle/CircleWorkspace.tsx"),"utf8");expect(workspace).toContain("PERFORMANCE COMPARISON");expect(workspace).toContain("circleComparisonSetting");expect(workspace).toContain("ADMIN PREVIEW");expect(workspace).toContain("percentage point");expect(workspace).toContain("CIRCLE AVERAGE");expect(workspace).toContain('selectComparisonMode("benchmark")');expect(workspace).toContain('selectComparisonMode("group")');expect(workspace).toContain('action:"setComparisonMode"');expect(workspace).toContain("Contribution consistency and Circle activity stay separate from investment returns.");expect(workspace).not.toContain("TOTAL CIRCLE BALANCE");});
 it("matches the web Portfolio Hub structure without a standalone transactions section",()=>{const workspace=readFileSync(resolve(process.cwd(),"src/components/circle/CircleWorkspace.tsx"),"utf8");for(const title of ["Shared holdings","Shared closed positions","Allocation comparisons","Performance ranking","Circle watchlists"])expect(workspace).toContain(title);expect(workspace).not.toContain('title={`Transactions');expect(workspace).toContain("Authorized portfolio data is unavailable.");expect(workspace).toContain("sharedPortfolio.data");});
});
