import {describe,expect,it} from "vitest";
import {readdirSync,readFileSync,statSync} from "node:fs";
import {join,resolve} from "node:path";
import {CircleSharedDataResponseSchema} from "../contracts/v1";
import {normalizeCircleSharedData} from "../src/features/circle/normalize-shared-portfolio";
import {circleComparisonDiagnostics,circleComparisonDiagnosticsLabel,circleComparisonSummary} from "../src/features/circle/comparison";
import {buildCircleReport,type CircleReportSources} from "../src/features/circle/reporting";

// Batch 7 (Derrick, Dec 20, 2026): forget the mobileGetCircleData shared
// portfolio section — the server answers "Unknown section" and its other
// sections carry no member financials. Pull what is needed from the
// existing deployed web function getCircleSharedData and enforce each
// member's ledger switches on the phone, reports included. No new Base44
// section. Fixtures below are the loader payload shape (Aug 2026 reference):
// members, sharedHoldings (SPAXX included regardless of Cash Balance),
// sharedBalances, sharedCashBalances[{cash}], sharedActivities,
// sharedAllocations, sharedPerformance, sharedClosedPositions,
// categoryFlags, privacies[], selections, adminPrivacyMode, adminOverrides.

const legacyAllOn={show_holdings:true,show_balances:true,show_closed_positions:true,show_cash:true,show_gains_losses:true,show_performance:true,show_transactions:true,show_allocations:true};
const canonicalAllOn={privacy_categories:{open_holdings:true,position_details:true,closed_positions:true,cash_balance:true,gain_loss:true,performance:true}};
const visAll={symbol:true,quantity:true,price:true,market_value:true,cost_basis:true,gain_loss:true};

function loaderPayload(over:Record<string,unknown>={}){
 return {
  members:[{id:"m1",user_id:"u1",user_name:"Derrick",user_email:"derrick@example.com",membership_status:"active"},{id:"m2",user_id:"u2",user_name:"Jay",user_email:"jay@example.com",membership_status:"active"},{id:"m3",user_id:"u3",user_name:"Sam",user_email:"sam@example.com",membership_status:"active"}],
  privacies:[{id:"p1",user_id:"u1",...legacyAllOn},{id:"p2",user_id:"u2",...legacyAllOn},{id:"p3",user_id:"u3",...canonicalAllOn}],
  selections:[{id:"s1",user_id:"u1",account_ids_json:'["acct-secret-1"]'},{id:"s2",user_id:"u2",account_ids_json:'["acct-secret-2"]'}],
  sharedHoldings:[
   {member_name:"Jay",member_id:"u2",symbol:"MSFT",security_name:"Microsoft",quantity:777,price:888,market_value:987654,cost_basis:876543,gain_loss:765432,gain_loss_pct:65.43,asset_type:"Stock",brokerage_name:"Fidelity",_vis:visAll,_show_performance:true,_admin_overridden:false},
   {member_name:"Jay",member_id:"u2",symbol:"SPAXX",security_name:"Fidelity Government Money Market Fund",quantity:543210,price:1,market_value:543210,cost_basis:543210,gain_loss:0,gain_loss_pct:null,asset_type:"Money Market",brokerage_name:"Fidelity",_vis:visAll,_show_performance:true,_admin_overridden:false},
  ],
  sharedBalances:[{member_name:"Jay",member_id:"u2",account_id:"acct-secret-2",brokerage_name:"Fidelity",total_value:321098,cash:432109}],
  sharedCashBalances:[{member_name:"Jay",member_id:"u2",account_id:"acct-secret-2",brokerage_name:"Fidelity",cash:432109}],
  sharedActivities:[{member_name:"Jay",member_id:"u2",activity_type:"trade",raw_type:"buy",symbol:"TSLA",amount:222333,quantity:3,price:888,trade_date:"2026-12-01",settlement_date:"2026-12-02",currency:"USD",account_name:"Individual"}],
  sharedAllocations:[{member_name:"Jay",member_id:"u2",asset_type:"Stock",market_value:111999,pct:69.5}],
  sharedPerformance:[
   {member_name:"Derrick",member_id:"u1",member_email:"derrick@example.com",total_value:1000,cost_basis:900,gain_loss:100,gain_loss_pct:10,show_balances:true,show_gains:true,show_performance:true},
   {member_name:"Jay",member_id:"u2",total_value:321098,cost_basis:210987,gain_loss:110111,gain_loss_pct:20,show_balances:true,show_gains:true,show_performance:true},
   {member_name:"Sam",member_id:"u3",total_value:800,cost_basis:850,gain_loss:-50,gain_loss_pct:-5,show_balances:true,show_gains:true,show_performance:true},
  ],
  sharedClosedPositions:[{member_name:"Jay",member_id:"u2",position_key:"CLSD::2026-01-01::2026-02-01",symbol:"CLSD",security_name:"Closed Co",asset_type:"Stock",quantity:44,cost_basis:555444,proceeds:654321,short_term_gain_loss:98999,long_term_gain_loss:0,total_gain_loss:98999,return_pct:17.82,open_date:"2026-01-01",close_date:"2026-02-01",_admin_overridden:false}],
  categoryFlags:{holdingsEnabled:true,balancesEnabled:true,allocationsEnabled:true,performanceEnabled:true,gainsEnabled:true,cashEnabled:true,transactionsEnabled:true,closedPositionsEnabled:true},
  adminPrivacyMode:"off",
  adminOverrides:[],
  ...over,
 };
}
const viewer={id:"u1",email:"derrick@example.com"};
const withJayPrivacy=(privacy:Record<string,unknown>)=>loaderPayload({privacies:[{id:"p1",user_id:"u1",...legacyAllOn},{id:"p2",user_id:"u2",...privacy},{id:"p3",user_id:"u3",...canonicalAllOn}]});

describe("Batch 7 getCircleSharedData channel",()=>{
 it("everyone sharing Performance: benchmark average and group rank from the loader payload",()=>{
  const result=CircleSharedDataResponseSchema.parse(normalizeCircleSharedData(loaderPayload(),viewer));
  expect(result.section).toBe("shared_data");
  expect(result.source).toBe("getCircleSharedData");
  const benchmark=circleComparisonSummary(result.sharedPerformance,{mode:"benchmark",enabled:true},"u1","derrick@example.com");
  expect(benchmark.sharingCount).toBe(3);
  expect(benchmark.averagePct).toBeCloseTo((10+20-5)/3);
  expect(benchmark.ownPct).toBe(10);
  const group=circleComparisonSummary(result.sharedPerformance,{mode:"group",enabled:true},"u1","derrick@example.com");
  expect(group.rank).toBe(2);
  expect(group.ranked.map(row=>row.member_id)).toEqual(["u2","u1","u3"]);
  const label=circleComparisonDiagnosticsLabel(circleComparisonDiagnostics(result.sharedPerformance,"u1","derrick@example.com"),result.performance_rows_received);
  expect(label).toContain("source getCircleSharedData");
  expect(label).toContain("3 performance rows received, 3 sharing");
 });
 it("cash alias fix: sharedCashBalances cash field and sharedBalances total merge without doubling",()=>{
  const result=normalizeCircleSharedData(loaderPayload(),viewer);
  expect(result.sharedCash).toEqual([expect.objectContaining({member_id:"u2",cash_balance:432109,total_value:321098,show_cash:true})]);
  expect(result.sharedHoldings.map((h:any)=>h.symbol)).toEqual(["MSFT","SPAXX"]);
 });
 it("raw privacies, selections, and account ids never enter the DTO",()=>{
  const result=normalizeCircleSharedData(loaderPayload(),viewer) as any;
  expect(result).not.toHaveProperty("privacies");
  expect(result).not.toHaveProperty("selections");
  expect(result).not.toHaveProperty("sharedBalances");
  expect(result).not.toHaveProperty("sharedCashBalances");
  const json=JSON.stringify(result);
  expect(json).not.toContain("acct-secret");
  expect(json).not.toContain("account_ids_json");
  expect(json).not.toContain("account_id");
 });
 it("api calls getCircleSharedData with circle_id; hook uses the shared-data key",()=>{
  const api=readFileSync(resolve(process.cwd(),"src/adapters/base44/api.ts"),"utf8");
  expect(api).toContain('invoke("getCircleSharedData",{circle_id:environmentId}');
  const hook=readFileSync(resolve(process.cwd(),"src/features/circle/useCircleEnvironment.ts"),"utf8");
  expect(hook).toContain('circleQueryKey(userId,environmentId,"shared-data")');
  expect(hook).toContain("cosharesApi.circleSharedData(environmentId");
  const navigation=readFileSync(resolve(process.cwd(),"src/features/circle/navigation.ts"),"utf8");
  expect(navigation).toContain('circle("shared-data")');
 });
 it("no abandoned section string remains in src, contracts, tests, or app",()=>{
  const banned=["shared","portfolio"].join("_");
  const walk=(dir:string):string[]=>readdirSync(dir).flatMap(name=>{const path=join(dir,name);return statSync(path).isDirectory()?walk(path):/\.(ts|tsx)$/.test(name)?[path]:[];});
  for(const dir of ["src","contracts","tests","app"])for(const file of walk(resolve(process.cwd(),dir)))expect(readFileSync(file,"utf8"),file).not.toContain(banned);
 });
 it("Coach reads no direct shared financials",()=>{
  const coach=readFileSync(resolve(process.cwd(),"src/components/circle/CircleCoach.tsx"),"utf8");
  expect(coach).not.toMatch(/sharedData|getCircleSharedData|sharedHoldings|sharedPerformance|sharedCash/);
 });
});

describe("Batch 7 mobile privacy gate over privacies records",()=>{
 it("HAvOK switches: SPAXX hidden and excluded from the count, details/gain/cash denied, performance and closed identity kept",()=>{
  // Open ON, Position Details OFF, Closed ON, Cash OFF, Gain/Loss OFF, Performance ON.
  const payload=withJayPrivacy({show_holdings:true,show_balances:false,show_closed_positions:true,show_cash:false,show_gains_losses:false,show_performance:true,show_transactions:false,show_allocations:true});
  const result=normalizeCircleSharedData(payload,viewer);
  expect(result.sharedHoldings.map((h:any)=>h.symbol)).toEqual(["MSFT"]);
  expect(result.sharedHoldings).toHaveLength(1);
  expect(result.sharedHoldings[0]).toMatchObject({quantity:null,price:null,market_value:null,cost_basis:null,gain_loss:null,gain_loss_pct:65.43});
  expect(result.sharedCash).toEqual([]);
  expect(result.categoryFlags.cashEnabled).toBe(false);
  const jay=result.sharedPerformance.find((row:any)=>row.member_id==="u2");
  expect(jay).toMatchObject({total_value:null,cost_basis:null,gain_loss:null,gain_loss_pct:20,show_performance:true});
  expect(result.sharedClosedPositions[0]).toMatchObject({symbol:"CLSD",quantity:null,cost_basis:null,proceeds:null,total_gain_loss:null,return_pct:17.82});
  expect(result.sharedActivities).toEqual([]);
  expect(result.sharedAllocations[0]).toMatchObject({market_value:null,pct:null});
  const json=JSON.stringify(result);
  for(const sentinel of ["SPAXX","543210","432109","987654","765432","321098"])expect(json).not.toContain(sentinel);
 });
 const denials:[string,Record<string,unknown>,string[]][]=[
  ["open_holdings",{show_holdings:false},["MSFT","987654"]],
  ["position_details",{show_balances:false},["987654","876543"]],
  ["closed_positions",{show_closed_positions:false},["CLSD","654321"]],
  ["cash_balance",{show_cash:false},["SPAXX","543210","432109"]],
  ["gain_loss",{show_gains_losses:false},["765432","321098","110111"]],
  ["performance",{show_performance:false},["65.43"]],
  ["transactions",{show_transactions:false},["222333"]],
  ["allocations",{show_allocations:false},["69.5"]],
 ];
 for(const [category,off,sentinels] of denials){
  it(`explicit ${category} denial discards its values even when the loader over-sends`,()=>{
   const result=normalizeCircleSharedData(withJayPrivacy({...legacyAllOn,...off}),viewer);
   const json=JSON.stringify(result);
   for(const sentinel of sentinels)expect(json,sentinel).not.toContain(sentinel);
   if(category==="performance"){
    const jay=result.sharedPerformance.find((row:any)=>row.member_id==="u2");
    expect(jay).toMatchObject({gain_loss_pct:null,show_performance:false});
    const summary=circleComparisonSummary(result.sharedPerformance as any,{mode:"group",enabled:true},"u1","derrick@example.com");
    expect(summary.ranked.map(row=>row.member_id)).toEqual(["u1","u3"]);
   }
   if(category==="open_holdings")expect(result.sharedHoldings).toEqual([]);
   if(category==="closed_positions")expect(result.sharedClosedPositions).toEqual([]);
  });
 }
 it("canonical privacy_categories in the ledger record gate the same way",()=>{
  const payload=withJayPrivacy({privacy_categories:{open_holdings:true,position_details:true,closed_positions:true,cash_balance:false,gain_loss:true,performance:false}});
  const result=normalizeCircleSharedData(payload,viewer);
  expect(JSON.stringify(result)).not.toContain("SPAXX");
  expect(result.sharedPerformance.find((row:any)=>row.member_id==="u2")).toMatchObject({gain_loss_pct:null,show_performance:false});
 });
 it("admin-overridden categories respect the loader and are not re-denied",()=>{
  const payload=withJayPrivacy({...legacyAllOn,show_cash:false,show_performance:false});
  const result=normalizeCircleSharedData({...payload,adminOverrides:["show_cash","show_performance"]},viewer);
  expect(result.sharedHoldings.map((h:any)=>h.symbol)).toContain("SPAXX");
  expect(result.sharedCash[0]).toMatchObject({cash_balance:432109});
  expect(result.sharedPerformance.find((row:any)=>row.member_id==="u2")).toMatchObject({gain_loss_pct:20,show_performance:true});
 });
 it("viewer always keeps their own rows; own Performance off still excludes them from sharing",()=>{
  const payload=loaderPayload({
   privacies:[{id:"p1",user_id:"u1",...legacyAllOn,show_cash:false,show_performance:false,show_holdings:false}],
   sharedHoldings:[{member_name:"Derrick",member_id:"u1",symbol:"SPAXX",security_name:"Fidelity Government Money Market Fund",quantity:111222,price:1,market_value:111222,asset_type:"Money Market",_vis:visAll,_show_performance:false}],
   sharedCashBalances:[{member_name:"Derrick",member_id:"u1",account_id:"acct-secret-1",cash:111222}],
   sharedBalances:[],
   sharedPerformance:[{member_name:"Derrick",member_id:"u1",member_email:"derrick@example.com",total_value:1000,cost_basis:900,gain_loss:100,gain_loss_pct:10,show_balances:true,show_gains:true,show_performance:false}],
  });
  const result=normalizeCircleSharedData(payload,viewer);
  expect(result.sharedHoldings.map((h:any)=>h.symbol)).toEqual(["SPAXX"]);
  expect(result.sharedCash[0]).toMatchObject({cash_balance:111222});
  expect(result.sharedPerformance[0]).toMatchObject({gain_loss_pct:10,show_performance:false,is_viewer:true});
  const summary=circleComparisonSummary(result.sharedPerformance as any,{mode:"benchmark",enabled:true},"u1","derrick@example.com");
  expect(summary.sharingCount).toBe(0);
  expect(summary.ownPct).toBe(10);
 });
 it("unknown member: row flags are honored, no record and no flags drops values fail-closed",()=>{
  const payload=loaderPayload({
   privacies:[],
   sharedPerformance:[
    {member_name:"Jay",member_id:"u2",total_value:321098,cost_basis:210987,gain_loss:110111,gain_loss_pct:20,show_balances:true,show_gains:true,show_performance:true},
    {member_name:"Sam",member_id:"u3",total_value:800,cost_basis:850,gain_loss:-50,gain_loss_pct:-5},
   ],
  });
  const result=normalizeCircleSharedData(payload,viewer);
  expect(result.sharedPerformance.find((row:any)=>row.member_id==="u2")).toMatchObject({gain_loss_pct:20,show_performance:true,total_value:321098});
  // Kept as a row so the admin diagnostic counts the drop reason.
  expect(result.sharedPerformance.find((row:any)=>row.member_id==="u3")).toMatchObject({gain_loss_pct:null,total_value:null,gain_loss:null,show_performance:false});
  const diagnostics=circleComparisonDiagnostics(result.sharedPerformance as any,"u1","derrick@example.com");
  expect(diagnostics.dropped.performanceSwitchOff).toBe(1);
  // Holding _vis flags still prove Jay's fields; cash with no evidence drops.
  expect(result.sharedHoldings.map((h:any)=>h.symbol)).toEqual(["MSFT"]);
  expect(result.sharedCash).toEqual([]);
  expect(JSON.stringify(result)).not.toContain("432109");
 });
});

describe("Batch 7 reports built only from the gated DTO",()=>{
 // Batch 8 mapping (mirrors CircleReportStudio): every gated row enters
 // with nullable fields; each denied category's values are absent inside
 // the report instead of the member vanishing for missing one switch.
 function reportFor(payload:unknown){
  const shared=normalizeCircleSharedData(payload,viewer) as any;
  const sources:CircleReportSources={
   members:[{id:"m1",user_id:"u1",user_name:"Derrick",user_email:"derrick@example.com",role_in_circle:"admin",membership_status:"active",joined_date:"2026-01-01"},{id:"m2",user_id:"u2",user_name:"Jay",user_email:"jay@example.com",role_in_circle:"member",membership_status:"active",joined_date:"2026-01-01"}] as any,
   ideas:[],watchlists:[],feeds:[],tasks:{tasks:[],assignments:[],messages:[],unread:0,can_manage:false,me_id:"u1"} as any,
   holdings:shared.sharedHoldings.map((item:any)=>({memberId:item.member_id,security:item.symbol,assetType:item.asset_type,isCash:item.is_cash_equivalent,shares:item.quantity,marketValue:item.market_value,costBasis:item.cost_basis,unrealizedGainLoss:item.gain_loss,returnPct:item.gain_loss_pct,valuationDate:"2026-12-20",is_viewer:item.is_viewer,_vis:item._vis,_show_performance:item._show_performance,...(item.privacy_categories?{privacy_categories:item.privacy_categories}:{})})),
   closedPositions:shared.sharedClosedPositions.map((item:any)=>({memberId:item.member_id,symbol:item.symbol,assetType:item.asset_type,closeDate:item.close_date,quantity:item.quantity,costBasis:item.cost_basis,proceeds:item.proceeds,totalGainLoss:item.total_gain_loss,returnPct:item.return_pct,is_viewer:item.is_viewer,...(item.privacy_categories?{privacy_categories:item.privacy_categories}:{})})),
   cash:shared.sharedCash.map((item:any)=>({memberId:item.member_id,cashBalance:item.cash_balance,is_viewer:item.is_viewer,...(item.privacy_categories?{privacy_categories:item.privacy_categories}:{})})),
   performanceRows:shared.sharedPerformance.map((item:any)=>({memberId:item.member_id,totalValue:item.total_value,costBasis:item.cost_basis,gainLoss:item.gain_loss,returnPct:item.gain_loss_pct,is_viewer:item.is_viewer,...(item.privacy_categories?{privacy_categories:item.privacy_categories}:{})})),
   transactions:shared.sharedActivities.filter((item:any)=>item.is_viewer&&item.amount!=null).map((item:any,index:number)=>({id:`t-${index}`,circleId:"c1",memberId:item.member_id,transactionId:`t-${index}`,tradeDate:item.trade_date,type:item.side||item.activity_type,security:item.symbol,shares:item.quantity??0,price:item.price??0,amount:item.amount,brokerageAccountId:"privacy-filtered",created_date:item.trade_date})),
  };
  return buildCircleReport({reportId:"circle_performance",period:"all",comparison:"none",memberIds:["u1"],now:new Date("2026-12-20T12:00:00")},sources);
 }
 it("all sharing: Circle Performance aggregates every member despite a stale selection, never cross-member transactions",()=>{
  const report=reportFor(loaderPayload());
  const json=JSON.stringify(report);
  expect(json).toContain("MSFT");
  expect(json).toContain("987,654");
  expect(json).toContain("CLSD");
  expect(json).toContain("SPAXX");
  expect(json).not.toContain("222,333");
  expect(report.summary.find(item=>item.label==="Members in scope")?.value).toBe("2");
  expect(report.sourceNote).toContain("getCircleSharedData");
 });
 // Per-category: denied values absent, everything else still reported.
 const reportDenials:[string,Record<string,unknown>,string[],string[]][]=[
  ["open_holdings",{show_holdings:false},["MSFT","987,654","SPAXX"],["CLSD"]],
  ["position_details",{show_balances:false},["987,654","876,543"],["MSFT","765,432"]],
  ["closed_positions",{show_closed_positions:false},["CLSD","654,321"],["MSFT"]],
  ["cash_balance",{show_cash:false},["SPAXX","543,210","432,109"],["MSFT"]],
  ["gain_loss",{show_gains_losses:false},["765,432","110,111","98,999"],["MSFT","987,654"]],
  ["performance",{show_performance:false},["65.43","20.0%"],["MSFT","765,432"]],
 ];
 for(const [category,off,absent,present] of reportDenials){
  it(`${category} denial absents only its values in report output`,()=>{
   const json=JSON.stringify(reportFor(withJayPrivacy({...legacyAllOn,...off})));
   for(const sentinel of absent)expect(json,sentinel).not.toContain(sentinel);
   for(const sentinel of present)expect(json,sentinel).toContain(sentinel);
   expect(json).not.toContain("222,333");
  });
 }
});
