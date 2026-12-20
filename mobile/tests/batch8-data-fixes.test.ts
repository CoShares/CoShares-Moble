import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {CircleDataSchema,CircleSharedDataResponseSchema} from "../contracts/v1";
import {normalizeCircleSharedData} from "../src/features/circle/normalize-shared-portfolio";
import {circlePrivacyCategories,resolveCirclePrivacySwitches,type CirclePrivacyCategories} from "../src/features/circle/privacy";
import {sanitizeCircleDataPayload} from "../src/features/circle/sanitize-circle-data";
import {isCircleEmptyShell,preserveVerifiedSnapshot,retryEmptyShell} from "../src/query/snapshots";

// Batch 8 workstream A (Derrick screenshots, Dec 20, 2026): comparison card
// cleanup, reload flakiness, and the Position Details switch showing ON on
// mobile while web had it OFF (Open ON, Position Details OFF, Closed ON,
// Cash OFF, Gain/Loss OFF, Performance ON; Portfolio Hub matched web).

const derrickWeb={show_holdings:true,show_balances:false,show_closed_positions:true,show_cash:false,show_gains_losses:false,show_performance:true};
const derrickSwitches:CirclePrivacyCategories={open_holdings:true,position_details:false,closed_positions:true,cash_balance:false,gain_loss:false,performance:true};
const legacyAllOn={show_holdings:true,show_balances:true,show_closed_positions:true,show_cash:true,show_gains_losses:true,show_performance:true};
const viewer={id:"u1",email:"derrick@example.com"};

function loaderPayload(viewerPrivacy:Record<string,unknown>){
 return {
  privacies:[{id:"p1",user_id:"u1",user_email:"derrick@example.com",...viewerPrivacy},{id:"p2",user_id:"u2",...legacyAllOn}],
  sharedHoldings:[{member_name:"Jay",member_id:"u2",symbol:"MSFT",security_name:"Microsoft",quantity:7,price:8,market_value:56,cost_basis:40,gain_loss:16,gain_loss_pct:40,asset_type:"Stock",_vis:{symbol:true,quantity:true,price:true,market_value:true,cost_basis:true,gain_loss:true},_show_performance:true}],
  sharedPerformance:[
   {member_name:"Derrick",member_id:"u1",member_email:"derrick@example.com",total_value:1000,cost_basis:900,gain_loss:100,gain_loss_pct:14.37,show_balances:false,show_gains:false,show_performance:true},
   {member_name:"Jay",member_id:"u2",total_value:1000,cost_basis:900,gain_loss:100,gain_loss_pct:9.88,show_balances:true,show_gains:true,show_performance:true},
  ],
  sharedActivities:[],sharedAllocations:[],sharedClosedPositions:[],sharedCashBalances:[],
 };
}

describe("Batch 8 comparison card cleanup",()=>{
 const workspace=readFileSync(resolve(process.cwd(),"src/components/circle/CircleWorkspace.tsx"),"utf8");
 it("drops the PROCESS paragraph in benchmark and group modes (one hero)",()=>{
  expect(workspace).not.toContain("Contribution consistency");
  expect(workspace).not.toContain(">PROCESS<");
  expect(workspace).not.toContain("processDivider");
 });
 it("keeps performance, circle average, points, sharing count, admin setting",()=>{
  for(const copy of ["YOUR PERFORMANCE","CIRCLE AVERAGE","percentage point","who share performance","Admin setting:","of ${summary.sharingCount}"])expect(workspace).toContain(copy);
 });
 it("shows the admin diagnostic only when data is unavailable or errored",()=>{
  expect(workspace).toContain("diagnostic=isAdmin&&(portfolioUnavailable||circle.sharedData.isError||circle.sharedData.data?.performance_rows_received===0)");
  expect(workspace).not.toContain("ADMIN PREVIEW: members still see the saved mode");
 });
});

describe("Batch 8 privacy switches read the Hub ledger record",()=>{
 it("web-shaped viewer row: Position Details off reads off, all six exact",()=>{
  const result=CircleSharedDataResponseSchema.parse(normalizeCircleSharedData(loaderPayload(derrickWeb),viewer));
  expect(result.viewer_privacy).toEqual(derrickSwitches);
  expect(resolveCirclePrivacySwitches(result.viewer_privacy,undefined)).toEqual(derrickSwitches);
 });
 it("each category off in the web record turns only that switch off",()=>{
  const legacyKey:Record<keyof CirclePrivacyCategories,string>={open_holdings:"show_holdings",position_details:"show_balances",closed_positions:"show_closed_positions",cash_balance:"show_cash",gain_loss:"show_gains_losses",performance:"show_performance"};
  for(const key of Object.keys(legacyKey) as (keyof CirclePrivacyCategories)[]){
   const result=normalizeCircleSharedData(loaderPayload({...legacyAllOn,[legacyKey[key]]:false}),viewer);
   const switches=resolveCirclePrivacySwitches(result.viewer_privacy,undefined);
   expect(switches[key]).toBe(false);
   for(const other of Object.keys(legacyKey) as (keyof CirclePrivacyCategories)[])if(other!==key)expect(switches[other]).toBe(true);
  }
 });
 it("stale canonical true never resurrects a legacy switch web turned off",()=>{
  const divergent={...derrickWeb,privacy_categories:{open_holdings:true,position_details:true,closed_positions:true,cash_balance:true,gain_loss:true,performance:true}};
  expect(circlePrivacyCategories(divergent)).toEqual(derrickSwitches);
  const result=normalizeCircleSharedData(loaderPayload(divergent),viewer);
  expect(resolveCirclePrivacySwitches(result.viewer_privacy,undefined)).toEqual(derrickSwitches);
 });
 it("viewer ledger wins over a divergent privacy section; section fills unknowns only",()=>{
  const sectionAllOn={privacy_categories:{open_holdings:true,position_details:true,closed_positions:true,cash_balance:true,gain_loss:true,performance:true}};
  expect(resolveCirclePrivacySwitches(derrickSwitches,sectionAllOn)).toEqual(derrickSwitches);
  expect(resolveCirclePrivacySwitches({position_details:false},derrickWeb)).toEqual(derrickSwitches);
 });
 it("unknown is not ON: no record, partial record, and empty sources stay off",()=>{
  const allOff={open_holdings:false,position_details:false,closed_positions:false,cash_balance:false,gain_loss:false,performance:false};
  expect(resolveCirclePrivacySwitches(undefined,undefined)).toEqual(allOff);
  expect(resolveCirclePrivacySwitches({performance:true},undefined)).toEqual({...allOff,performance:true});
  expect(normalizeCircleSharedData(loaderPayload({}),viewer).viewer_privacy).toBeUndefined();
 });
 it("privacy section aliases survive sanitize and the contract invents no denial",()=>{
  const sanitized=sanitizeCircleDataPayload({section:"privacy",privacy:{id:"p1",user_id:"u1",show_position_details:false,show_open_holdings:true,secret_note:"x"}}) as any;
  expect(sanitized.privacy).toEqual({id:"p1",user_id:"u1",show_position_details:false,show_open_holdings:true});
  const parsed=CircleDataSchema.parse({section:"privacy",privacy:{id:"p1",user_id:"u1",privacy_categories:{open_holdings:true,position_details:true,closed_positions:true,cash_balance:true,gain_loss:true,performance:true}}});
  expect(parsed.privacy?.show_balances).toBeUndefined();
  expect(circlePrivacyCategories(parsed.privacy).position_details).toBe(true);
 });
});

describe("Batch 8 reload determinism",()=>{
 const good={section:"shared_data",source:"getCircleSharedData",performance_rows_received:4,sharedHoldings:[{symbol:"MSFT"}],sharedActivities:[],sharedAllocations:[],sharedPerformance:[{member_id:"u1"},{member_id:"u2"}],sharedClosedPositions:[],sharedCash:[]};
 const shell={section:"shared_data",source:"getCircleSharedData",performance_rows_received:0,sharedHoldings:[],sharedActivities:[],sharedAllocations:[],sharedPerformance:[],sharedClosedPositions:[],sharedCash:[]};
 it("good -> empty shell -> good keeps the verified data throughout",()=>{
  expect(isCircleEmptyShell(shell)).toBe(true);
  expect(isCircleEmptyShell(good)).toBe(false);
  const afterShell=preserveVerifiedSnapshot(good,shell);
  expect(afterShell).toBe(good);
  expect(preserveVerifiedSnapshot(afterShell,good)).toBe(good);
 });
 it("cold start empty -> good renders good within the same load",async()=>{
  const sequence=[shell,shell,good];let calls=0;
  const value=await retryEmptyShell(async()=>sequence[calls++],isCircleEmptyShell,{sleep:async()=>{}});
  expect(value).toBe(good);
  expect(calls).toBe(3);
 });
 it("a shell that persists is returned honestly, and errors still throw",async()=>{
  let calls=0;
  const value=await retryEmptyShell(async()=>{calls++;return shell;},isCircleEmptyShell,{sleep:async()=>{}});
  expect(value).toBe(shell);
  expect(calls).toBe(3);
  await expect(retryEmptyShell(async()=>{throw new Error("down");},isCircleEmptyShell,{sleep:async()=>{}})).rejects.toThrow("down");
 });
 it("overview and privacy shells never replace verified records",()=>{
  const overview={section:"overview",circle:{id:"c1",display_name:"HAvOK"}};
  expect(preserveVerifiedSnapshot(overview,{section:"overview"})).toBe(overview);
  expect(preserveVerifiedSnapshot(overview,{section:"overview",circle:null})).toBe(overview);
  const privacy={section:"privacy",privacy:{id:"p1",user_id:"u1",show_balances:false}};
  expect(preserveVerifiedSnapshot(privacy,{section:"privacy",privacy:null})).toBe(privacy);
  expect(isCircleEmptyShell({section:"privacy",privacy:null})).toBe(true);
 });
 it("legitimate updates land: rows received with sharing off, all-off record",()=>{
  const unshared={...shell,performance_rows_received:4,sharedPerformance:[{member_id:"u1",show_performance:false}]};
  expect(isCircleEmptyShell(unshared)).toBe(false);
  expect(preserveVerifiedSnapshot(good,unshared)).toBe(unshared);
  const allOff={section:"privacy",privacy:{id:"p1",user_id:"u1",show_holdings:false,show_balances:false,show_closed_positions:false,show_cash:false,show_gains_losses:false,show_performance:false}};
  const before={section:"privacy",privacy:{id:"p1",user_id:"u1",show_balances:true}};
  expect(preserveVerifiedSnapshot(before,allOff)).toBe(allOff);
 });
 it("circle ledger reads are wired through the shell retry",()=>{
  const hook=readFileSync(resolve(process.cwd(),"src/features/circle/useCircleEnvironment.ts"),"utf8");
  expect(hook).toContain("retryEmptyShell(fetch,isCircleEmptyShell)");
  expect(hook.match(/ledgerRead\(\(\)=>cosharesApi\./g)).toHaveLength(3);
 });
});
