import {describe,expect,it} from "vitest";
import {CircleSharedPortfolioResponseSchema} from "../contracts/v1";
import {normalizeCircleSharedPortfolio} from "../src/features/circle/normalize-shared-portfolio";
import {isCircleCashHolding} from "../src/features/circle/privacy";

// Derrick's web HAvOK settings (Dec 20, 2026): Open Holdings ON, Position
// Details OFF, Closed Positions ON, Cash Balance OFF, Gain/Loss OFF,
// Performance ON. Cash must be absent for other members, 1-for-1 with web.
const categories=(cash:boolean)=>({open_holdings:true,position_details:false,closed_positions:true,cash_balance:cash,gain_loss:false,performance:true});
const holding=(over:Record<string,unknown>={})=>({member_name:"Derrick",member_id:"u1",symbol:"MSFT",security_name:"Microsoft Corporation Common Stock",quantity:10,price:500,market_value:5000,cost_basis:4660,gain_loss:340,gain_loss_pct:7.2,asset_type:"Stock",_vis:{symbol:true,quantity:false,price:false,market_value:false,cost_basis:false,gain_loss:false},_show_performance:true,privacy_categories:categories(false),...over});
const spaxx=(over:Record<string,unknown>={})=>holding({symbol:"SPAXX",security_name:"Fidelity Government Money Market Fund",quantity:12000,price:1,market_value:12000,cost_basis:12000,gain_loss:0,gain_loss_pct:null,asset_type:"Money Market",...over});

describe("Cash Balance 1-for-1 parity",()=>{
 it("detects cash by flag, asset type, ticker, and money-market naming",()=>{
  expect(isCircleCashHolding({symbol:"SPAXX"})).toBe(true);
  expect(isCircleCashHolding({symbol:"VMFXX",security_name:"Vanguard Federal Money Market"})).toBe(true);
  expect(isCircleCashHolding({asset_type:"cash_sweep"})).toBe(true);
  expect(isCircleCashHolding({is_cash_equivalent:true,symbol:"XYZ"})).toBe(true);
  expect(isCircleCashHolding({symbol:"MSFT",security_name:"Microsoft Corporation"})).toBe(false);
  expect(isCircleCashHolding({symbol:"VOO",security_name:"Vanguard S&P 500 ETF"})).toBe(false);
 });
 it("hides SPAXX entirely when Cash Balance is off and Open Holdings is on",()=>{
  const out=normalizeCircleSharedPortfolio({sharedHoldings:[holding(),spaxx()],sharedBalances:[{member_name:"Derrick",member_id:"u1",cash_balance:12000,privacy_categories:categories(false)}],sharedAllocations:[{member_name:"Derrick",member_id:"u1",asset_type:"Cash",market_value:12000,pct:70,privacy_categories:categories(false)}]});
  expect(out.sharedHoldings.map((h:any)=>h.symbol)).toEqual(["MSFT"]);
  expect(JSON.stringify(out)).not.toContain("SPAXX");
  expect(JSON.stringify(out)).not.toContain("12000");
  expect(out.sharedCash).toEqual([]);
  expect(out.sharedAllocations).toEqual([]);
  expect(out.categoryFlags.cashEnabled).toBe(false);
 });
 it("shows cash holding and balance when Cash Balance is on, amount independent of Position Details",()=>{
  const out=normalizeCircleSharedPortfolio({sharedHoldings:[holding({privacy_categories:categories(true)}),spaxx({privacy_categories:categories(true)})],sharedBalances:[{member_name:"Derrick",member_id:"u1",cash_balance:12000,privacy_categories:categories(true)}]});
  const cash=out.sharedHoldings.find((h:any)=>h.symbol==="SPAXX");
  expect(cash).toMatchObject({is_cash_equivalent:true,show_cash:true,market_value:12000,quantity:null,price:null});
  expect(out.sharedCash).toEqual([expect.objectContaining({member_id:"u1",cash_balance:12000,show_cash:true})]);
  expect(out.categoryFlags.cashEnabled).toBe(true);
  expect(()=>CircleSharedPortfolioResponseSchema.parse(out)).not.toThrow();
 });
 it("viewer always sees their own cash even with the switch off",()=>{
  const out=normalizeCircleSharedPortfolio({sharedHoldings:[spaxx({is_viewer:true})],sharedBalances:[{member_name:"Derrick",member_id:"u1",is_viewer:true,cash_balance:12000,privacy_categories:categories(false)}]});
  expect(out.sharedHoldings).toHaveLength(1);
  expect(out.sharedHoldings[0]).toMatchObject({symbol:"SPAXX",market_value:12000,show_cash:true});
  expect(out.sharedCash[0].cash_balance).toBe(12000);
 });
 it("denied cash amount is discarded, not retained in the DTO",()=>{
  const out=normalizeCircleSharedPortfolio({sharedBalances:[{member_name:"Alex",member_id:"u2",show_cash:false,cash_balance:9999}]});
  expect(out.sharedCash).toEqual([]);
  expect(JSON.stringify(out)).not.toContain("9999");
 });
 it("position details require Open Holdings, same as web",()=>{
  const out=normalizeCircleSharedPortfolio({sharedHoldings:[holding({privacy_categories:{...categories(false),open_holdings:false,position_details:true},_vis:{symbol:false,quantity:true,price:true,market_value:true,cost_basis:true,gain_loss:false}})]});
  expect(out.sharedHoldings[0]).toMatchObject({symbol:"",quantity:null,price:null,market_value:null,cost_basis:null,gain_loss_pct:7.2});
 });
 it("performance return and name survive under their own categories (web hub rows)",()=>{
  const out=normalizeCircleSharedPortfolio({sharedHoldings:[holding()]});
  expect(out.sharedHoldings[0]).toMatchObject({symbol:"MSFT",security_name:"Microsoft Corporation Common Stock",gain_loss_pct:7.2,gain_loss:null,quantity:null,market_value:null});
 });
});
