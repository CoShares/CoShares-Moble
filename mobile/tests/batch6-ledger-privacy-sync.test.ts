import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,expect,it} from "vitest";
import {BootstrapResponseSchema,CircleDataSchema,CircleMutationSchema,CircleSharedPortfolioResponseSchema,DashboardResponseSchema,InteractionFeedSchema,InteractionMutationSchema} from "../contracts/v1";
import {sanitizeCircleDataPayload} from "../src/features/circle/sanitize-circle-data";
import {circleComparisonDiagnostics,circleComparisonDiagnosticsLabel,circleComparisonSummary,sharingPerformanceMemberIds} from "../src/features/circle/comparison";
import {circleInvalidationKeys} from "../src/features/circle/navigation";
import {normalizeCircleSharedPortfolio} from "../src/features/circle/normalize-shared-portfolio";
import {CIRCLE_CASH_BALANCE_NOTE,CIRCLE_PARTICIPATING_ACCOUNTS_NOTE,circlePrivacyCategories,circlePrivacyMutation,circleRowCategoryAuthorized,saveCirclePrivacyToLedger} from "../src/features/circle/privacy";
import {queryRetry} from "../src/query/client";
import {ServiceError,unwrapResponse} from "../src/services/errors";

const allOn={open_holdings:true,position_details:true,closed_positions:true,cash_balance:true,gain_loss:true,performance:true};
// Exact ledger privacy record shape (contracts/status): legacy web show_*
// fields plus the canonical privacy_categories object.
const ledgerRecord={id:"p1",user_id:"u1",show_holdings:true,show_balances:true,show_closed_positions:true,show_cash:true,show_gains_losses:true,show_performance:true,privacy_categories:{...allOn},updated_date:"2026-12-20T00:00:00Z"};

describe("Batch 6 privacy chain: ledger record to mobile switches",()=>{
 it("reads every ledger switch ON as ON, canonical and legacy spellings",()=>{
  expect(circlePrivacyCategories(ledgerRecord)).toEqual(allOn);
  expect(circlePrivacyCategories({show_holdings:true,show_balances:true,show_closed_positions:true,show_cash:true,show_gains_losses:true,show_performance:true})).toEqual(allOn);
  expect(circlePrivacyCategories({privacy_categories:{show_holdings:true,show_balances:true,show_closed_positions:true,show_cash:true,show_gains_losses:true,show_performance:true}})).toEqual(allOn);
  expect(circlePrivacyCategories({privacy_categories:{performance_pct:true}}).performance).toBe(true);
  expect(circlePrivacyCategories({show_performance_pct:true}).performance).toBe(true);
  expect(circlePrivacyCategories({})).toEqual({open_holdings:false,position_details:false,closed_positions:false,cash_balance:false,gain_loss:false,performance:false});
 });
 it("writes canonical six plus legacy ledger fields in one updatePrivacy payload",()=>{
  expect(circlePrivacyMutation(allOn,"2026-12-20T00:00:00Z")).toEqual({action:"updatePrivacy",privacy_categories:allOn,show_holdings:true,show_balances:true,show_closed_positions:true,show_cash:true,show_gains_losses:true,show_performance:true,expected_updated_date:"2026-12-20T00:00:00Z"});
 });
});

describe("Batch 6 privacy save: ledger is the source of truth",()=>{
 it("saves, refetches privacy and shared_portfolio, and confirms against the ledger",async()=>{
  const calls:string[]=[];
  const confirmed=await saveCirclePrivacyToLedger({
   manage:async body=>{calls.push(`manage:${body.action}`);expect(body).toMatchObject({privacy_categories:allOn,show_performance:true});return {};},
   refetchPrivacy:async()=>{calls.push("privacy");return ledgerRecord;},
   refetchSharedPortfolio:async()=>{calls.push("shared");return {};},
  },allOn,ledgerRecord.updated_date);
  expect(confirmed).toEqual(allOn);
  expect(calls).toEqual(["manage:updatePrivacy","privacy","shared"]);
 });
 it("never fakes a save when the server action is undeployed or rejects",async()=>{
  await expect(saveCirclePrivacyToLedger({manage:async()=>{throw new ServiceError("not_found","This record is no longer available.");},refetchPrivacy:async()=>ledgerRecord,refetchSharedPortfolio:async()=>({})},allOn)).rejects.toThrow(/was not saved to the shared ledger.*updatePrivacy server action may not be deployed/);
  await expect(saveCirclePrivacyToLedger({manage:async()=>({error:{message:"Privacy record is locked."}}),refetchPrivacy:async()=>ledgerRecord,refetchSharedPortfolio:async()=>({})},allOn)).rejects.toThrow(/was not saved.*Privacy record is locked/);
 });
 it("rolls back when the refetched ledger does not confirm the switches",async()=>{
  await expect(saveCirclePrivacyToLedger({manage:async()=>({}),refetchPrivacy:async()=>({...ledgerRecord,show_performance:false,privacy_categories:{...allOn,performance:false}}),refetchSharedPortfolio:async()=>({})},allOn)).rejects.toThrow(/did not confirm/);
  await expect(saveCirclePrivacyToLedger({manage:async()=>({}),refetchPrivacy:async()=>undefined,refetchSharedPortfolio:async()=>({})},allOn)).rejects.toThrow(/could not be re-read to confirm/);
 });
});

// Exact shared_portfolio projection shape with every member's Performance
// sharing ON in the ledger: rows prove authorization by inclusion plus
// _vis/show_* flags, no privacy_authorized stamp, no is_viewer.
const allSharingProjection={
 section:"shared_portfolio",
 members:[{id:"m1",user_id:"u1"}],privacies:[{user_id:"u1",show_performance:true}],selections:[{user_id:"u1",account_ids_json:"[]"}],
 sharedBalances:[{member_id:"u2",account_id:"acct-2",cash_balance:500,total_value:1500}],
 sharedHoldings:[{member_name:"Jay",member_id:"u2",symbol:"AAA",security_name:"Alpha",quantity:10,price:5,market_value:50,cost_basis:40,gain_loss:10,gain_loss_pct:25,asset_type:"Stock",_vis:{symbol:true,quantity:true,price:true,market_value:true,cost_basis:true,gain_loss:true},_show_performance:true}],
 sharedActivities:[{member_name:"Derrick",member_id:"u1",activity_type:"buy",symbol:"AAA",amount:100,trade_date:"2026-12-01"}],
 sharedAllocations:[{member_name:"Jay",member_id:"u2",asset_type:"Stock",market_value:50,pct:100}],
 sharedPerformance:[
  {member_name:"Derrick",member_id:"u1",member_email:"derrick@example.com",total_value:1000,cost_basis:900,gain_loss:100,gain_loss_pct:11.11,show_balances:true,show_gains:true,show_performance:true},
  {member_name:"Jay",member_id:"u2",total_value:1500,cost_basis:1400,gain_loss:100,gain_loss_pct:7.14,show_balances:true,show_gains:true,show_performance:true},
  {member_name:"Sam",member_id:"u3",total_value:800,cost_basis:850,gain_loss:-50,gain_loss_pct:-5.88,show_balances:true,show_gains:true,show_performance:"true"},
 ],
 sharedClosedPositions:[{member_name:"Jay",member_id:"u2",position_key:"AAA-1",symbol:"AAA",quantity:2,cost_basis:20,proceeds:30,total_gain_loss:10,return_pct:50,open_date:"2026-01-01",close_date:"2026-02-01"}],
 categoryFlags:{holdingsEnabled:false,balancesEnabled:true,allocationsEnabled:false,performanceEnabled:false,gainsEnabled:true,cashEnabled:false,transactionsEnabled:false,closedPositionsEnabled:false},
};

describe("Batch 6 privacy chain: projection to comparison and Portfolio Hub",()=>{
 it("counts every sharing member when ledger Performance sharing is ON for all",()=>{
  const result=CircleSharedPortfolioResponseSchema.parse(normalizeCircleSharedPortfolio(allSharingProjection));
  const summary=circleComparisonSummary(result.sharedPerformance,{mode:"group",enabled:true},"u1","derrick@example.com");
  expect(summary.sharingCount).toBe(3);
  expect(summary.ranked.map(row=>row.member_id)).toEqual(["u1","u2","u3"]);
  expect(summary.rank).toBe(1);
  expect(summary.averagePct).toBeCloseTo((11.11+7.14-5.88)/3);
  expect(summary.state).toBe("ready");
  const diagnostics=circleComparisonDiagnostics(result.sharedPerformance,"u1","derrick@example.com");
  expect(diagnostics).toMatchObject({received:3,sharing:3,viewerMatched:true});
  expect(Object.values(diagnostics.dropped)).toEqual([0,0,0,0,0]);
  // Hub gating per category on the same rows.
  expect(circleRowCategoryAuthorized(result.sharedHoldings[0],"open_holdings","u1")).toBe(true);
  expect(circleRowCategoryAuthorized(result.sharedAllocations[0],"position_details","u1")).toBe(true);
  expect(circleRowCategoryAuthorized(result.sharedClosedPositions[0],"closed_positions","u1")).toBe(true);
  expect(circleRowCategoryAuthorized(result.sharedPerformance[1],"gain_loss","u1")).toBe(true);
  expect(circleRowCategoryAuthorized(result.sharedPerformance[1],"performance","u1")).toBe(true);
  // A stale false category flag cannot hide authorized rows that arrived.
  expect(result.categoryFlags.performanceEnabled).toBe(true);
  expect(result.categoryFlags.holdingsEnabled).toBe(true);
  expect(result.performance_rows_received).toBe(3);
  // Raw balances/cash/account records never enter client state.
  expect(result).not.toHaveProperty("sharedBalances");
  expect(JSON.stringify(result)).not.toContain("acct-2");
 });
 it("accepts performance field-name variants without dropping sharing rows",()=>{
  const result=CircleSharedPortfolioResponseSchema.parse(normalizeCircleSharedPortfolio({member_performance:[
   {member_id:"u1",member_name:"Derrick",performance_pct:4.5,privacy_categories:{show_performance:true}},
   {member_id:"u2",member_name:"Jay",returnPercentage:2.5,share_performance:true},
   {member_id:"u3",member_name:"Sam",performance:{return_pct:1.5},show_performance:1},
  ]}));
  const summary=circleComparisonSummary(result.sharedPerformance,{mode:"benchmark",enabled:true},"u1");
  expect(summary.sharingCount).toBe(3);
  expect(summary.averagePct).toBeCloseTo((4.5+2.5+1.5)/3);
 });
 it("diagnostic names the dropping layer with value-free reason counts",()=>{
  const rows=[
   {member_id:"u1",member_name:"A",gain_loss_pct:5,show_performance:true},
   {member_id:"u2",member_name:"B",gain_loss_pct:null,show_performance:true},
   {member_id:"u3",member_name:"C",gain_loss_pct:5,show_performance:false},
   {member_id:"u4",member_name:"D",gain_loss_pct:5,show_performance:true,privacy_authorized:false},
   {member_id:"u5",member_name:"E",gain_loss_pct:5,show_performance:true,admin_comparison_allowed:false},
   {member_id:"u1",member_name:"A2",gain_loss_pct:9,show_performance:true},
  ];
  const diagnostics=circleComparisonDiagnostics(rows,"viewer-x");
  expect(diagnostics).toMatchObject({received:6,sharing:1,viewerMatched:false,dropped:{noReturnValue:1,performanceSwitchOff:1,privacyDenied:1,adminComparisonGate:1,duplicateMember:1}});
  const label=circleComparisonDiagnosticsLabel(diagnostics,7);
  expect(label).toContain("6 performance rows received (7 sent by server), 1 sharing");
  expect(label).toContain("no return value from server ×1");
  expect(label).toContain("your row was not matched");
  expect(label).not.toContain("5");
 });
 it("aligns average, ranking, and sharing count on one sharing set",()=>{
  const rows=[
   {member_id:"u1",member_name:"A",gain_loss_pct:10,show_performance:true},
   {member_id:"u2",member_name:"B",gain_loss_pct:20,show_performance:true,admin_comparison_allowed:false},
   {member_id:"u3",member_name:"C",gain_loss_pct:null,show_performance:false},
  ];
  const summary=circleComparisonSummary(rows,{mode:"group",enabled:true},"u1");
  expect(summary.sharingCount).toBe(1);
  expect(summary.averagePct).toBe(10);
  expect(summary.ranked).toHaveLength(1);
  expect([...sharingPerformanceMemberIds(rows)]).toEqual(["u1"]);
 });
});

describe("Batch 6 client discard of denied values",()=>{
 it("nulls denied performance, holding, allocation, and closed-position values on arrival",()=>{
  const result=CircleSharedPortfolioResponseSchema.parse(normalizeCircleSharedPortfolio({
   sharedPerformance:[{member_id:"u2",member_name:"Jay",total_value:1500,cost_basis:1400,gain_loss:100,gain_loss_pct:7.14,cash_balance:500,show_balances:false,show_gains:false,show_performance:false}],
   sharedHoldings:[{member_id:"u2",member_name:"Jay",symbol:"AAA",security_name:"Alpha",quantity:10,price:5,market_value:50,cost_basis:40,gain_loss:10,gain_loss_pct:25,asset_type:"Stock",_vis:{symbol:false,quantity:false,price:false,market_value:false,cost_basis:false,gain_loss:false},_show_performance:false}],
   sharedAllocations:[{member_id:"u2",member_name:"Jay",asset_type:"Stock",market_value:50,pct:100,privacy_categories:{...allOn,position_details:false}}],
   sharedClosedPositions:[{member_id:"u2",member_name:"Jay",position_key:"k1",symbol:"AAA",quantity:2,cost_basis:20,proceeds:30,total_gain_loss:10,return_pct:50,open_date:"2026-01-01",close_date:"2026-02-01",privacy_categories:{...allOn,position_details:false,gain_loss:false,performance:false}}],
   sharedActivities:[{member_id:"u2",member_name:"Jay",amount:100,privacy_authorized:false},{member_id:"u1",member_name:"Derrick",amount:50}],
  }));
  expect(result.sharedPerformance[0]).toMatchObject({total_value:null,cost_basis:null,gain_loss:null,gain_loss_pct:null,show_performance:false});
  expect(JSON.stringify(result)).not.toContain("cash_balance\":500");
  expect(result.sharedHoldings[0]).toMatchObject({symbol:"",security_name:"",quantity:null,price:null,market_value:null,cost_basis:null,gain_loss:null,gain_loss_pct:null});
  expect(result.sharedAllocations[0]).toMatchObject({market_value:null,pct:null});
  expect(result.sharedClosedPositions[0]).toMatchObject({symbol:"AAA",quantity:null,cost_basis:null,proceeds:null,total_gain_loss:null,return_pct:null});
  expect(result.sharedActivities.map(row=>row.member_id)).toEqual(["u1"]);
 });
 it("survives an absurd numeric date without rejecting the projection",()=>{
  const result=CircleSharedPortfolioResponseSchema.parse(normalizeCircleSharedPortfolio({sharedClosedPositions:[{member_id:"u2",symbol:"AAA",open_date:99999999999999999,close_date:"2026-02-01"}]}));
  expect(result.sharedClosedPositions[0].open_date).toBeNull();
  expect(result.sharedClosedPositions[0].close_date).toBe("2026-02-01");
 });
 it("strips raw privacy/member payloads from every Circle section",()=>{
  const sanitized=sanitizeCircleDataPayload({section:"members",privacies:[{user_id:"u2"}],selections:[{user_id:"u2"}],privacy:{...ledgerRecord,holdings_privacy:[{symbol:"AAA"}],secret_note:"x"},members:[{id:"m1",user_id:"u1",user_name:"Derrick",user_email:"d@example.com",role_in_circle:"admin",membership_status:"active",joined_date:"2026-01-01",brokerage_account_id:"acct-9"}]}) as any;
  expect(sanitized).not.toHaveProperty("privacies");
  expect(sanitized).not.toHaveProperty("selections");
  expect(sanitized.privacy).not.toHaveProperty("holdings_privacy");
  expect(sanitized.privacy).not.toHaveProperty("secret_note");
  expect(sanitized.members[0]).not.toHaveProperty("brokerage_account_id");
  expect(CircleDataSchema.parse(sanitized).members).toHaveLength(1);
 });
});

describe("Batch 6 per-row recovery and mutation echo",()=>{
 it("keeps good Circle rows when sibling rows are malformed or null",()=>{
  const result=CircleDataSchema.parse({section:"overview",circle:{id:"c1",display_name:"HAvOK",description:null,member_limit:null},members:[{id:"m1",user_id:"u1",user_name:null},{user_id:"no-id"}],watchlists:[{id:"w1",name:null},{name:"no-id"}],pending_invitations:[{id:"i1"}],ideas:[{id:"idea1",title:null},null]});
  expect(result.circle?.description).toBe("");
  expect(result.members).toHaveLength(1);
  expect(result.watchlists).toHaveLength(1);
  expect(result.pending_invitations).toHaveLength(1);
  expect(result.ideas).toHaveLength(1);
 });
 it("keeps feed rows with an unknown channel and drops only bad posts",()=>{
  const result=InteractionFeedSchema.parse({channel:"announcements",posts:[{id:"p1",channel:"announcements",body:"Hi"},{body:"no id"}],polls:[{id:"poll1"}]});
  expect(result.channel).toBe("everyone");
  expect(result.posts).toHaveLength(1);
  expect(result.posts[0].channel).toBe("everyone");
  expect(result.polls).toHaveLength(1);
 });
 it("does not report a successful mutation as failed for a missing action echo",()=>{
  expect(CircleMutationSchema.parse({ok:true}).action).toBe("");
  expect(InteractionMutationSchema.parse({deleted:true}).action).toBe("");
 });
 it("filters unknown bootstrap environments/capabilities and sparse dashboard rows",()=>{
  const bootstrap=BootstrapResponseSchema.parse({apiVersion:"v1",user:{id:"u1",displayName:"Derrick"},environments:[{environment:"circle",environmentId:"c1",name:"HAvOK",role:"admin",capabilities:["read:overview","future:thing"]},{environment:"community",environmentId:"x1",name:"Community",role:"member",capabilities:[]}]});
  expect(bootstrap.environments).toHaveLength(1);
  expect(bootstrap.environments[0].capabilities).toEqual(["read:overview"]);
  const dashboard=DashboardResponseSchema.parse({soloPortfolioValue:0,soloHasConnection:false,soloProfileId:null,activeClubs:0,activeCircles:1,clubIndividualValue:0,totalValue:0,networkSize:0,dashboard:{apiVersion:"v1",user:{id:"u1",displayName:"Derrick",email:"d@example.com"},clubs:[],circles:[{id:"c1"}]}});
  expect(dashboard.dashboard.circles).toHaveLength(1);
 });
 it("preserves plain server error messages instead of discarding them",()=>{
  expect(()=>unwrapResponse({data:{error:{code:"PRIVACY_LOCKED",message:"Privacy record is locked."}}})).toThrow("Privacy record is locked.");
  expect(()=>unwrapResponse({data:{success:false,message:"Comparison mode was not saved."}})).toThrow("Comparison mode was not saved.");
 });
});

describe("Batch 6 cache, keys, and honest copy",()=>{
 it("cross-invalidates privacy and comparison writes including dashboard/bootstrap",()=>{
  const privacyKeys=circleInvalidationKeys("u1","c1","privacy").map(key=>key.join("/"));
  expect(privacyKeys).toContain("v1/u1/circle/c1/privacy");
  expect(privacyKeys).toContain("v1/u1/circle/c1/shared-portfolio");
  expect(privacyKeys).toContain("v1/u1/dashboard");
  expect(privacyKeys).toContain("v1/u1/bootstrap");
  expect(circleInvalidationKeys("u1","c1","comparison").map(key=>key.join("/"))).toContain("v1/u1/circle/c1/overview");
 });
 it("does not retry contract or authorization failures",()=>{
  expect(queryRetry(0,new ServiceError("invalid_response","bad"))).toBe(false);
  expect(queryRetry(0,new ServiceError("forbidden","no"))).toBe(false);
  expect(queryRetry(0,new ServiceError("unavailable","later"))).toBe(true);
  expect(queryRetry(3,new ServiceError("unavailable","later"))).toBe(false);
 });
 it("keeps Circle financials fresh and stops fetching unused sections",()=>{
  const hook=readFileSync(resolve(process.cwd(),"src/features/circle/useCircleEnvironment.ts"),"utf8");
  expect(hook).toContain("staleTime:60_000,refetchOnMount:true,refetchOnWindowFocus:true");
  expect(hook).not.toContain('circleData(environmentId,"activity")');
  expect(hook).not.toContain('circleData(environmentId,"reports")');
 });
 it("unifies duplicate ideas/members/feed/tasks keys and user-scopes photos",()=>{
  const community=readFileSync(resolve(process.cwd(),"src/components/circle/CircleCommunityScreen.tsx"),"utf8");
  const studio=readFileSync(resolve(process.cwd(),"src/components/circle/CircleReportStudio.tsx"),"utf8");
  expect(community).toContain('circleQueryKey(userId,ref.environmentId,"ideas")');
  expect(community).toContain('circleQueryKey(userId,ref.environmentId,"members")');
  expect(community).toContain('["interaction-photo",userId??"anonymous",image.file_uri]');
  expect(studio).toContain('"feed-everyone"');
  expect(studio).not.toContain("report-feed-");
  expect(studio).not.toContain("privacy_authorized:true");
  expect(studio).not.toContain('valuationDate:""');
 });
 it("honors comparison-off in the Portfolio Hub and labels cash/participating honestly",()=>{
  const workspace=readFileSync(resolve(process.cwd(),"src/components/circle/CircleWorkspace.tsx"),"utf8");
  expect(workspace).toContain("Comparison is turned off");
  expect(workspace).toContain("CIRCLE_PARTICIPATING_ACCOUNTS_NOTE");
  expect(workspace).toContain("circleComparisonDiagnosticsLabel");
  expect(CIRCLE_CASH_BALANCE_NOTE).toMatch(/SPAXX.*even when Open Holdings is on/);
  expect(CIRCLE_PARTICIPATING_ACCOUNTS_NOTE).toMatch(/not on mobile yet/);
 });
});
