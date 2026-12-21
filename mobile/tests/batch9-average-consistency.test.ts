import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,expect,it} from "vitest";
import {circleAverageReturn,circleComparisonSummary,hasPlaceholderPerformanceRows,isPlaceholderPerformanceRow} from "../src/features/circle/comparison";
import {isCircleEmptyShell,preserveVerifiedSnapshot,retryEmptyShell} from "../src/query/snapshots";
import {coachRequestBody} from "../src/adapters/base44/coach";

// Batch 9 fix 4 (Derrick screenshot): own +14.37%, Circle average +4.79%
// with 3 sharing; reload +9.88%, still 3 sharing. 4.79*3=14.37 exactly,
// so the interim payload's other two sharing rows summed to zero —
// uncomputed 0% placeholders counted in the same numerator/denominator.
// The average math was deterministic; the payload was partial, and
// snapshot protection only rejected all-empty shells, so the partial
// payload overwrote/rendered as verified data.
const row=(id:string,pct:number,extra:object={})=>({member_id:id,member_name:id,gain_loss_pct:pct,show_performance:true,total_value:null,cost_basis:null,gain_loss:null,...extra});
const partial=[row("derrick",14.37,{is_viewer:true,total_value:11437,cost_basis:10000,gain_loss:1437}),row("m2",0),row("m3",0)];
const complete=[partial[0],row("m2",9.27,{total_value:10927,cost_basis:10000,gain_loss:927}),row("m3",6.0,{total_value:10600,cost_basis:10000,gain_loss:600})];
const payload=(rows:unknown[],extra:object={})=>({section:"shared_data",source:"getCircleSharedData",performance_rows_received:rows.length,sharedHoldings:[{symbol:"MSFT"}],sharedActivities:[],sharedAllocations:[],sharedPerformance:rows,sharedClosedPositions:[],sharedCash:[],...extra});

describe("Batch 9 fix 4 average consistency",()=>{
 it("reproduces the 4.79 interim and the 9.88 reload from the same 3 sharing rows",()=>{
  expect(circleAverageReturn(partial)).toEqual({returnPct:4.79,memberCount:3});
  expect(circleAverageReturn(complete).returnPct).toBeCloseTo(9.88,10);
  expect(circleComparisonSummary(complete,{mode:"benchmark",enabled:true},"derrick").averagePct).toBeCloseTo(9.88,10);
 });
 it("flags uncorroborated/inconsistent 0% sharing rows, trusts corroborated zero",()=>{
  expect(hasPlaceholderPerformanceRows(partial)).toBe(true);
  expect(hasPlaceholderPerformanceRows(complete)).toBe(false);
  expect(isPlaceholderPerformanceRow(row("z",0,{total_value:10000,cost_basis:10000,gain_loss:0}))).toBe(false);
  expect(isPlaceholderPerformanceRow(row("z",0,{gain_loss:250}))).toBe(true);
  expect(isPlaceholderPerformanceRow(row("z",0,{total_value:10250,cost_basis:10000}))).toBe(true);
  expect(isPlaceholderPerformanceRow(row("z",0,{show_performance:false}))).toBe(false);
 });
 it("partial payload never replaces verified data; complete payload lands",()=>{
  const verified=payload(complete),interim=payload(partial);
  expect(isCircleEmptyShell(interim)).toBe(true);
  expect(preserveVerifiedSnapshot(verified,interim)).toBe(verified);
  expect(preserveVerifiedSnapshot(interim,verified)).toBe(verified);
 });
 it("cold load re-reads past the partial payload within the same load",async()=>{
  const sequence=[payload(partial),payload(partial),payload(complete)];let calls=0;
  const value=await retryEmptyShell(async()=>sequence[calls++],isCircleEmptyShell,{sleep:async()=>{}});
  expect(calls).toBe(3);
  expect(circleAverageReturn((value as any).sharedPerformance).returnPct).toBeCloseTo(9.88,10);
 });
 it("a genuine stable 0% is accepted once confirmed, not held forever",()=>{
  const stable=payload(partial,{performance_confirmed:true});
  expect(isCircleEmptyShell(stable)).toBe(false);
  expect(preserveVerifiedSnapshot(payload(complete),stable)).toBe(stable);
 });
 it("same member under two ids counts once (denominator cannot inflate)",()=>{
  const dup=[row("derrick",14.37,{member_email:"D@Example.com"}),row("membership-9",14.37,{member_email:"d@example.com"}),row("m2",6)];
  expect(circleAverageReturn(dup).memberCount).toBe(2);
  expect(circleAverageReturn(dup).returnPct).toBeCloseTo(10.185,10);
 });
 it("hook confirmation-reads shared data and tags stable payloads confirmed",()=>{
  const hook=readFileSync(resolve(process.cwd(),"src/features/circle/useCircleEnvironment.ts"),"utf8");
  expect(hook).toContain("performance_confirmed:true");
  expect(hook).toContain("queryFn:sharedRead");
 });
});

describe("Batch 9 API audit mobile fixes",()=>{
 it("coach sends one client request id per send for server-side charge dedupe",()=>{
  const body=coachRequestBody({soloProfileId:"s1",prompt:"Hi",modelId:"m",creditSource:"auto",useData:false,clientRequestId:"req-1"});
  expect(body.client_request_id).toBe("req-1");
  expect(coachRequestBody({soloProfileId:"s1",prompt:"Hi",modelId:"m",creditSource:"auto",useData:false})).not.toHaveProperty("client_request_id");
  const ai=readFileSync(resolve(process.cwd(),"src/services/ai.ts"),"utf8");
  expect(ai).toContain("input.clientRequestId ?? globalThis.crypto?.randomUUID?.()");
 });
 it("solo sync reports partial provider failure instead of hiding the success",()=>{
  const api=readFileSync(resolve(process.cwd(),"src/adapters/base44/api.ts"),"utf8");
  expect(api).toContain("Promise.allSettled(routes.map");
  expect(api).toContain('status:"partial"');
  expect(api).not.toContain("ClubSettings.filter({club_id:solo_profile_id},\"-created_date\",10).catch");
  expect(api).toContain('returnUrl:"coshares://flow/callback",redirect_url:"coshares://flow/callback"');
 });
});
