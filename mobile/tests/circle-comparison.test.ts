import {describe,expect,it} from "vitest";
import {circleAverageReturn,circleComparisonMode,circleComparisonPreferenceKey,circleComparisonRows,groupComparisonAuthorized} from "../src/features/circle/comparison";

const row=(overrides:Partial<Parameters<typeof groupComparisonAuthorized>[0]>={})=>({member_id:"member-1",member_name:"Member One",gain_loss_pct:8.4,show_performance:true,admin_comparison_allowed:true,member_privacy_authorized:true,privacy_authorized:true,privacy_categories:{performance:true},...overrides});

describe("Premium Circle comparison privacy",()=>{
 it("defaults every missing or unknown setting to Benchmark",()=>{
  expect(circleComparisonMode(undefined)).toBe("benchmark");
  expect(circleComparisonMode("legacy")).toBe("benchmark");
  expect(circleComparisonMode("GROUP")).toBe("group");
 });

 it("requires both the admin and member privacy gates for Group mode",()=>{
  expect(groupComparisonAuthorized(row())).toBe(true);
  expect(groupComparisonAuthorized(row({admin_comparison_allowed:false}))).toBe(false);
  expect(groupComparisonAuthorized(row({member_privacy_authorized:false}))).toBe(false);
  expect(groupComparisonAuthorized(row({privacy_categories:{performance:false}}))).toBe(false);
  expect(groupComparisonAuthorized(row({privacy_authorized:false}))).toBe(false);
  expect(groupComparisonAuthorized(row({show_performance:false}))).toBe(false);
 });

 it("accepts the established server-filtered performance projection when new ledger metadata is absent",()=>{
  const legacyAuthorized={member_id:"member-2",member_name:"Member Two",gain_loss_pct:10.01,show_performance:true};
  expect(groupComparisonAuthorized(legacyAuthorized)).toBe(true);
  expect(circleAverageReturn([legacyAuthorized])).toEqual({returnPct:10.01,memberCount:1});
 });

 it("shows only the viewer in Benchmark mode and never falls back to another member",()=>{
  const rows=[row(),row({member_id:"viewer",member_name:"Viewer",is_viewer:true,show_performance:false,member_privacy_authorized:false,privacy_authorized:false,privacy_categories:{performance:false}})];
  expect(circleComparisonRows(rows,"benchmark","viewer").map(item=>item.member_id)).toEqual(["viewer"]);
  expect(circleComparisonRows([row()],"benchmark","viewer")).toEqual([]);
 });

 it("defines Benchmark as the average of privacy-authorized Circle returns",()=>{
  const average=circleAverageReturn([row({gain_loss_pct:10}),row({member_id:"member-2",gain_loss_pct:20}),row({member_id:"private",gain_loss_pct:90,member_privacy_authorized:false}),row({member_id:"hidden",gain_loss_pct:80,show_performance:false})]);
  expect(average).toEqual({returnPct:15,memberCount:2});
  expect(circleAverageReturn([row({member_privacy_authorized:false})])).toEqual({returnPct:null,memberCount:0});
 });

 it("isolates the mobile preference by signed-in member and Circle",()=>{
  expect(circleComparisonPreferenceKey("user-1","circle-1")).toBe("coshares.circle.user-1.circle-1.comparisonMode");
  expect(circleComparisonPreferenceKey("user-2","circle-1")).not.toBe(circleComparisonPreferenceKey("user-1","circle-1"));
 });

 it("omits Group rows carrying an explicit denial while retaining authorized legacy projections",()=>{
  const rows=[row(),row({member_id:"private",member_privacy_authorized:false}),row({member_id:"unspecified",admin_comparison_allowed:undefined,member_privacy_authorized:undefined})];
  expect(circleComparisonRows(rows,"group","viewer").map(item=>item.member_id)).toEqual(["member-1","unspecified"]);
 });
});
