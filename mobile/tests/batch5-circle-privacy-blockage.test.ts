import {describe,expect,it} from "vitest";
import {CircleSharedPortfolioResponseSchema} from "../contracts/v1";
import {normalizeCircleSharedPortfolio} from "../src/features/circle/normalize-shared-portfolio";
import {circleRowCategoryAuthorized} from "../src/features/circle/privacy";
import {circleComparisonSummary} from "../src/features/circle/comparison";

// Shape of the established web-authorized projection (buildCircleSharedData):
// rows prove authorization by inclusion + _vis/show_* flags. There is no
// privacy_authorized or privacy_categories stamp, no is_viewer, and the
// payload also carries raw members/privacies/selections records.
const webProjection={
 section:"shared_portfolio",
 members:[{id:"m1",user_id:"u1",user_name:"Derrick Anderson",user_email:"derrick@example.com",role_in_circle:"admin",membership_status:"active",joined_date:null},{id:"m2",user_id:"u2",user_name:null,user_email:null,role_in_circle:"member",membership_status:"active",joined_date:null}],
 privacies:[{id:"p1",user_id:"u1",show_performance:true,holdings_privacy_json:"[]"}],
 selections:[{id:"s1",user_id:"u1",account_ids_json:"[\"acct-1\"]"}],
 circle:{id:"circle-1",name:"HAvOK Starter Circle"},
 sharedHoldings:[{member_name:"Jay",member_id:"u2",symbol:"AAA",security_name:"Alpha",quantity:10,price:5,market_value:50,cost_basis:40,gain_loss:10,gain_loss_pct:25,asset_type:"Stock",brokerage_name:"Fidelity",_vis:{symbol:true,quantity:true,price:true,market_value:true,cost_basis:true,gain_loss:true},_show_performance:true,_admin_overridden:false}],
 sharedBalances:[{member_name:"Jay",member_id:"u2",account_id:"acct-2",total_value:50}],
 sharedActivities:[],
 sharedAllocations:[{member_name:"Jay",member_id:"u2",asset_type:"Stock",market_value:50,pct:100}],
 sharedPerformance:[
  {member_name:"Derrick Anderson",member_id:"u1",member_email:"derrick@example.com",total_value:1000,cost_basis:900,gain_loss:100,gain_loss_pct:11.11,show_balances:true,show_gains:true,show_performance:true},
  {member_name:"Jay",member_id:"u2",total_value:null,cost_basis:null,gain_loss:null,gain_loss_pct:5.26,show_balances:false,show_gains:false,show_performance:true},
  {member_name:"Private",member_id:"u3",total_value:null,cost_basis:null,gain_loss:null,gain_loss_pct:null,show_balances:false,show_gains:false,show_performance:false},
 ],
 sharedClosedPositions:[{member_name:"Jay",member_id:"u2",position_key:"AAA::2026-01-01::2026-02-01",symbol:"AAA",security_name:"Alpha",asset_type:"Stock",quantity:2,cost_basis:20,proceeds:30,short_term_gain_loss:10,long_term_gain_loss:null,total_gain_loss:10,return_pct:50,open_date:"2026-01-01",close_date:"2026-02-01",_admin_overridden:false}],
 categoryFlags:{holdingsEnabled:true,balancesEnabled:true,allocationsEnabled:true,performanceEnabled:true,gainsEnabled:true,cashEnabled:false,transactionsEnabled:false,closedPositionsEnabled:true},
 adminPrivacyMode:"off",
 adminOverrides:[],
};

describe("Batch 5 Circle privacy blockage",()=>{
 it("parses the web-authorized projection even with raw sibling records and null fields",()=>{
  const result=CircleSharedPortfolioResponseSchema.parse(normalizeCircleSharedPortfolio(webProjection));
  expect(result.sharedPerformance).toHaveLength(3);
  expect(result.sharedHoldings[0].symbol).toBe("AAA");
  // Raw privacy/account-selection records never enter client state.
  expect(result).not.toHaveProperty("privacies");
  expect(result).not.toHaveProperty("selections");
  expect(result.members).toEqual([]);
 });
 it("renders authorized cross-member rows that carry _vis/show_* instead of ledger metadata",()=>{
  const result=CircleSharedPortfolioResponseSchema.parse(normalizeCircleSharedPortfolio(webProjection));
  expect(circleRowCategoryAuthorized(result.sharedHoldings[0],"open_holdings","u1")).toBe(true);
  expect(circleRowCategoryAuthorized(result.sharedAllocations[0],"position_details","u1")).toBe(true);
  expect(circleRowCategoryAuthorized(result.sharedClosedPositions[0],"closed_positions","u1")).toBe(true);
 });
 it("still honors explicit denials and never exposes a non-sharing member",()=>{
  expect(circleRowCategoryAuthorized({member_id:"u2",privacy_authorized:false},"open_holdings","u1")).toBe(false);
  expect(circleRowCategoryAuthorized({member_id:"u2",privacy_categories:{open_holdings:false,position_details:true,closed_positions:true,cash_balance:true,gain_loss:true,performance:true}},"open_holdings","u1")).toBe(false);
  expect(circleRowCategoryAuthorized({member_id:"u2",show_performance:false},"performance","u1")).toBe(false);
  const result=CircleSharedPortfolioResponseSchema.parse(normalizeCircleSharedPortfolio(webProjection));
  const summary=circleComparisonSummary(result.sharedPerformance,{mode:"group",enabled:true},"u1","derrick@example.com");
  expect(summary.sharingCount).toBe(2);
  expect(summary.ranked.map(row=>row.member_id)).toEqual(["u1","u2"]);
  expect(summary.rank).toBe(1);
  expect(summary.averagePct).toBeCloseTo((11.11+5.26)/2);
 });
 it("does not invent a Performance denial from a partial categories object",()=>{
  const result=CircleSharedPortfolioResponseSchema.parse(normalizeCircleSharedPortfolio({sharedPerformance:[{member_id:"u2",member_name:"Jay",gain_loss_pct:7.5,show_performance:true,privacy_categories:{open_holdings:true}}]}));
  expect(result.sharedPerformance[0].show_performance).toBe(true);
  expect(result.sharedPerformance[0].gain_loss_pct).toBe(7.5);
  expect(result.sharedPerformance[0].privacy_categories).toBeUndefined();
 });
 it("folds an explicit Performance denial into show_performance and hides the value",()=>{
  const result=CircleSharedPortfolioResponseSchema.parse(normalizeCircleSharedPortfolio({sharedPerformance:[{member_id:"u2",member_name:"Jay",gain_loss_pct:7.5,show_performance:true,privacy_categories:{performance:false}}]}));
  expect(result.sharedPerformance[0].show_performance).toBe(false);
  expect(result.sharedPerformance[0].gain_loss_pct).toBeNull();
 });
 it("keeps the viewer's own performance visible and matches the viewer by email",()=>{
  const result=CircleSharedPortfolioResponseSchema.parse(normalizeCircleSharedPortfolio({sharedPerformance:[{member_id:"membership-9",member_name:"Derrick",member_email:"Derrick@Example.com",gain_loss_pct:3.2,show_performance:false,is_viewer:true}]}));
  expect(result.sharedPerformance[0].gain_loss_pct).toBe(3.2);
  const summary=circleComparisonSummary(result.sharedPerformance,{mode:"benchmark",enabled:true},"u1","derrick@example.com");
  expect(summary.ownPct).toBe(3.2);
  expect(summary.state).toBe("no_sharing_members");
 });
 it("survives null and sparse rows without blanking the projection",()=>{
  const result=CircleSharedPortfolioResponseSchema.parse(normalizeCircleSharedPortfolio({sharedPerformance:[null,{member_id:"u2",gain_loss_pct:"4.5",show_performance:1}],sharedHoldings:[null,{}],sharedActivities:[{member_id:"u2",settlement_date:1767225600000}],sharedClosedPositions:[{member_id:"u2",open_date:1767225600000}]}));
  expect(result.sharedPerformance).toHaveLength(1);
  expect(result.sharedPerformance[0].gain_loss_pct).toBe(4.5);
  expect(result.sharedActivities[0].settlement_date).toContain("2026");
 });
});
