import {describe,expect,it} from "vitest";
import {circleAverageReturn,circleComparisonAdminFallbackKey,circleComparisonMode,circleComparisonRows,circleComparisonSetting,circleComparisonSummary,groupComparisonAuthorized,rankedComparisonRows,sharingPerformance} from "../src/features/circle/comparison";

const row=(overrides:Partial<Parameters<typeof groupComparisonAuthorized>[0]>={})=>({member_id:"member-1",member_name:"Member One",gain_loss_pct:8.4,show_performance:true,admin_comparison_allowed:true,member_privacy_authorized:true,privacy_authorized:true,privacy_categories:{performance:true},...overrides});

describe("Premium Circle comparison (Derrick spec, Dec 19, 2026)",()=>{
 it("defaults every missing or unknown admin setting to Benchmark, enabled",()=>{
  expect(circleComparisonMode(undefined)).toBe("benchmark");
  expect(circleComparisonMode("legacy")).toBe("benchmark");
  expect(circleComparisonMode("GROUP")).toBe("group");
  expect(circleComparisonSetting(undefined)).toEqual({mode:"benchmark",enabled:true});
  expect(circleComparisonSetting({comparison_mode:"group"})).toEqual({mode:"group",enabled:true});
  expect(circleComparisonSetting({comparison_mode:"off"})).toEqual({mode:"benchmark",enabled:false});
  expect(circleComparisonSetting({comparison_mode:"group",comparison_enabled:false})).toEqual({mode:"group",enabled:false});
 });

 it("counts only members who share performance, viewer included only when sharing",()=>{
  expect(sharingPerformance(row())).toBe(true);
  expect(sharingPerformance(row({show_performance:false}))).toBe(false);
  expect(sharingPerformance(row({member_privacy_authorized:false}))).toBe(false);
  expect(sharingPerformance(row({privacy_categories:{performance:false}}))).toBe(false);
  expect(sharingPerformance(row({privacy_authorized:false}))).toBe(false);
  expect(sharingPerformance(row({gain_loss_pct:null}))).toBe(false);
  expect(sharingPerformance(row({is_viewer:true,show_performance:false}))).toBe(false);
  expect(groupComparisonAuthorized(row({admin_comparison_allowed:false}))).toBe(false);
 });

 it("accepts the established server-filtered performance projection when new ledger metadata is absent",()=>{
  const legacyAuthorized={member_id:"member-2",member_name:"Member Two",gain_loss_pct:10.01,show_performance:true};
  expect(groupComparisonAuthorized(legacyAuthorized)).toBe(true);
  expect(circleAverageReturn([legacyAuthorized])).toEqual({returnPct:10.01,memberCount:1});
 });

 it("benchmark is the simple average of sharing members only, duplicates counted once",()=>{
  const average=circleAverageReturn([row({gain_loss_pct:10}),row({gain_loss_pct:10}),row({member_id:"member-2",gain_loss_pct:20}),row({member_id:"private",gain_loss_pct:90,member_privacy_authorized:false}),row({member_id:"hidden",gain_loss_pct:80,show_performance:false}),row({member_id:"viewer",is_viewer:true,gain_loss_pct:60,show_performance:false})]);
  expect(average).toEqual({returnPct:15,memberCount:2});
  expect(circleAverageReturn([row({member_privacy_authorized:false})])).toEqual({returnPct:null,memberCount:0});
 });

 it("benchmark summary shows own vs average in percentage points and hides others",()=>{
  const rows=[row({member_id:"viewer",member_name:"Viewer",is_viewer:true,gain_loss_pct:12}),row({member_id:"member-2",gain_loss_pct:6}),row({member_id:"private",gain_loss_pct:90,show_performance:false})];
  const summary=circleComparisonSummary(rows,{mode:"benchmark",enabled:true},"viewer");
  expect(summary.averagePct).toBe(9);
  expect(summary.sharingCount).toBe(2);
  expect(summary.differencePp).toBe(3);
  expect(summary.state).toBe("ready");
  expect(circleComparisonRows(rows,"benchmark","viewer").map(item=>item.member_id)).toEqual(["viewer"]);
  expect(circleComparisonRows([row()],"benchmark","viewer")).toEqual([]);
 });

 it("group ranking sorts sharing members, ties share a rank, non-sharing absent",()=>{
  const rows=[row({member_id:"a",member_name:"A",gain_loss_pct:10}),row({member_id:"viewer",member_name:"Viewer",is_viewer:true,gain_loss_pct:20}),row({member_id:"c",member_name:"C",gain_loss_pct:20}),row({member_id:"d",member_name:"D",gain_loss_pct:-5}),row({member_id:"private",member_name:"Private",gain_loss_pct:99,show_performance:false})];
  const ranked=rankedComparisonRows(rows);
  expect(ranked.map(item=>[item.member_id,item.rank])).toEqual([["c",1],["viewer",1],["a",3],["d",4]]);
  const summary=circleComparisonSummary(rows,{mode:"group",enabled:true},"viewer");
  expect(summary.rank).toBe(1);
  expect(summary.sharingCount).toBe(4);
  expect(summary.viewerMemberId).toBe("viewer");
 });

 it("honest states: disabled, nobody sharing, viewer not sharing",()=>{
  expect(circleComparisonSummary([row()],{mode:"benchmark",enabled:false},"viewer").state).toBe("disabled");
  expect(circleComparisonSummary([row({show_performance:false})],{mode:"benchmark",enabled:true},"viewer").state).toBe("no_sharing_members");
  const notSharing=circleComparisonSummary([row({member_id:"viewer",is_viewer:true,gain_loss_pct:5,show_performance:false}),row({member_id:"member-2",gain_loss_pct:15})],{mode:"group",enabled:true},"viewer");
  expect(notSharing.state).toBe("viewer_not_sharing");
  expect(notSharing.rank).toBeNull();
  expect(notSharing.averagePct).toBe(15);
  expect(notSharing.sharingCount).toBe(1);
 });

 it("admin fallback key is per Circle, never a member preference",()=>{
  expect(circleComparisonAdminFallbackKey("circle-1")).toBe("coshares.circle.circle-1.comparisonModeAdminFallback");
 });
});
