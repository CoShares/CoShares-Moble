import {describe,expect,it} from "vitest";
import {buildSoloReport,periodRange,SOLO_REPORTS} from "../src/features/solo/reportEngine";

const source:any={
 portfolio:{apiVersion:"v1",generatedAt:"2026-12-01",balances:[{id:"b",accountId:"a1",accountName:"Main",brokerageName:"Broker",currency:"USD",cash:200,marketValue:1200,totalValue:1400,lastSynced:"2026-12-01"}],holdings:{items:[{id:"h",symbol:"ABC",securityName:"ABC Co",assetType:"Common Stock",isCashEquivalent:false,quantity:10,price:120,marketValue:1200,costBasis:1000,hasCostBasis:true,unrealizedGainLoss:200,unrealizedGainLossPct:20,currency:"USD",accountId:"a1",brokerageName:"Broker",lastSynced:"2026-12-01"}],total:1,hasMore:false,nextCursor:null},cash:{brokerCash:200,cashHoldingsMV:0,totalCash:200,cashHoldings:[]},allocation:{byAssetType:[{assetType:"Common Stock",marketValue:1200,allocationPct:100}],totalInvested:1200},performance:{portfolioValue:1400,totalCost:1000,totalGain:400,totalGainPct:40,unrealizedGainLoss:200}},
 activity:{apiVersion:"v1",generatedAt:"2026-12-01",activity:{items:[],total:0,hasMore:false,nextCursor:null},closedPositions:[]},
 brokerage:{apiVersion:"v1",generatedAt:"2026-12-01",brokerages:[{id:"broker",name:"Broker",status:"connected",lastSynced:"2026-12-01",accounts:[{id:"a1",name:"Main",maskedLast4:"1234",selected:true,lastSynced:"2026-12-01"}]}],catalog:[],eligibility:{tier:"elite",isElite:true,canUseSnaptrade:true,canUseConnecttrade:false,maxConnections:2,activeSource:"snaptrade",currentConnections:1}},
 ledger:{snapshots:[],activities:[{id:"d",club_id:"solo",trade_date:"2026-11-05",activity_type:"DIVIDEND",symbol:"ABC",amount:20,account_id:"a1",account_name:"Main"},{id:"old",club_id:"solo",trade_date:"2026-09-05",activity_type:"BUY",symbol:"ABC",amount:-100,account_id:"a1",account_name:"Main"}],holdings:[],balances:[{id:"b2",club_id:"solo",snapshot_date:"2026-11-30",total_value:1400,account_id:"a1",account_name:"Main"},{id:"b1",club_id:"solo",snapshot_date:"2026-10-31",total_value:1000,account_id:"a1",account_name:"Main"}],documents:[]},
};

describe("native Solo report engine",()=>{
 it("resolves historical month, quarter, annual, and custom ranges",()=>{
  expect(periodRange({type:"monthly",year:2026,month:2}).label).toBe("2026-02-01 – 2026-02-28");
  expect(periodRange({type:"quarterly",year:2026,quarter:2}).label).toBe("2026-04-01 – 2026-06-30");
  expect(periodRange({type:"annual",year:2026}).label).toBe("2026-01-01 – 2026-12-31");
  expect(periodRange({type:"custom",year:2026,start:"2026-03-02",end:"2026-03-08"}).label).toBe("2026-03-02 – 2026-03-08");
 });
 it("uses historical balance ledgers and period activity",()=>{
  const result=buildSoloReport({reportId:"performance_risk",period:{type:"monthly",year:2026,month:11},comparison:"prior_period"},source);
  expect(result.report.summary.find((item:any)=>item.label==="Ending value")?.value).toBe("$1,400.00");
  const performance=result.report.tables.find((table:any)=>table.title==="Performance");
  expect(performance?.rows).toContainEqual({metric:"Period opening value",value:"$1,000.00"});
  expect(performance?.rows).toContainEqual({metric:"Return excluding cash flows",value:"40.00%"});
  expect(result.report.tables.at(-1)?.title).toBe("Comparison");
  expect(result.report.tables.at(-1)?.rows[1]).toMatchObject({period:"Prior period",value:"$1,000.00"});
  const income=buildSoloReport({reportId:"transactions_cash_flow",period:{type:"monthly",year:2026,month:11},transactionType:"income"},source);
  expect(income.report.tables[0].rows).toHaveLength(1);
  expect(income.report.tables[0].rows[0]).toMatchObject({symbol:"ABC",amount:"$20.00"});
 });
 it("shows actual ledger-derived portfolio growth in Portfolio Summary",()=>{
  const historical={...source,ledger:{...source.ledger,balances:[
   {id:"opening",snapshot_date:"2026-10-31",total_value:1000,account_id:"a1",account_name:"Main"},
   {id:"day-one",snapshot_date:"2026-11-05",total_value:1100,account_id:"a1",account_name:"Main"},
   {id:"day-two",snapshot_date:"2026-11-18",total_value:1250,account_id:"a1",account_name:"Main"},
   {id:"closing",snapshot_date:"2026-11-30",total_value:1400,account_id:"a1",account_name:"Main"},
  ]}};
  const result=buildSoloReport({reportId:"portfolio_summary",period:{type:"monthly",year:2026,month:11}},historical);
  expect(result.report.summary).toEqual(expect.arrayContaining([
   {label:"Days of saved history",value:3},
   {label:"Opening value",value:"$1,100.00"},
   {label:"Latest value",value:"$1,400.00"},
   {label:"Change (excl. flows)",value:"$300.00"},
  ]));
  const growth=result.report.tables.find((table:any)=>table.title==="Daily portfolio values");
  expect(growth?.rows).toEqual([
   {date:"2026-11-05",value:"$1,100.00",cash:"Not available",invested:"Not available",change:"$0.00",growth:"0.00%"},
   {date:"2026-11-18",value:"$1,250.00",cash:"Not available",invested:"Not available",change:"$150.00",growth:"13.64%"},
   {date:"2026-11-30",value:"$1,400.00",cash:"Not available",invested:"Not available",change:"$300.00",growth:"27.27%"},
  ]);
 });
 it("keeps every daily ledger amount for long Portfolio Summary periods",()=>{
  const historical={...source,ledger:{...source.ledger,balances:[
   {id:"jan-one",snapshot_date:"2026-01-02",total_value:1000,account_id:"a1"},
   {id:"jan-two",snapshot_date:"2026-01-03",total_value:1010,account_id:"a1"},
   {id:"jun-one",snapshot_date:"2026-06-10",total_value:1200,account_id:"a1"},
   {id:"jun-two",snapshot_date:"2026-06-11",total_value:1210,account_id:"a1"},
  ]}};
  const result=buildSoloReport({reportId:"portfolio_summary",period:{type:"annual",year:2026}},historical);
  const daily=result.report.tables.find((table:any)=>table.title==="Daily portfolio values");
  expect(daily?.rows.map((row:any)=>row.date)).toEqual(["2026-01-02","2026-01-03","2026-06-10","2026-06-11"]);
 });
 it("uses the web PortfolioSnapshot ledger for daily Portfolio Summary metrics",()=>{
  const historical={...source,ledger:{...source.ledger,balances:[{id:"latest-only",snapshot_date:"2026-12-04",total_value:38786.19,account_id:"a1"}],snapshots:[
   {id:"s1",owner_ref:"solo",data_source:"snaptrade_sync",snapshot_date:"2026-10-30",total_value:40408.16,cash:10500,market_value:29908.16},
   {id:"s2",owner_ref:"solo",data_source:"snaptrade_sync",snapshot_date:"2026-10-31",total_value:40088.03,cash:10500,market_value:29588.03},
   {id:"s3",owner_ref:"solo",data_source:"snaptrade_sync",snapshot_date:"2026-12-04",total_value:9413.38,cash:2000,market_value:7413.38},
   {id:"s4",owner_ref:"solo",data_source:"snaptrade_sync",snapshot_date:"2026-12-04",total_value:29372.82,cash:4500,market_value:24872.82},
  ]}};
  const result=buildSoloReport({reportId:"portfolio_summary",period:{type:"custom",year:2026,start:"2026-10-30",end:"2026-12-04"}},historical);
  expect(result.report.summary).toEqual(expect.arrayContaining([
   {label:"Days of saved history",value:3},
   {label:"Opening value",value:"$40,408.16"},
   {label:"Latest value",value:"$38,786.20"},
  ]));
  const daily=result.report.tables.find((table:any)=>table.title==="Daily portfolio values");
  expect(daily?.rows).toHaveLength(3);
  expect(daily?.rows.at(-1)).toMatchObject({date:"2026-12-04",value:"$38,786.20",cash:"$6,500.00",invested:"$32,286.20"});
 });
 it("keeps Advanced reports behind the server-returned Elite entitlement",()=>{
  expect(()=>buildSoloReport({reportId:"annual_statement",period:{type:"annual",year:2026}},{...source,brokerage:{...source.brokerage,eligibility:{...source.brokerage.eligibility,isElite:false}}})).toThrow("Elite");
 });
 it("builds each of the seven on-demand report types without creating an archive",()=>{
  expect(SOLO_REPORTS.map(report=>report.id)).toEqual(["portfolio_summary","transactions_cash_flow","holdings_income","performance_risk","trading_closed","multi_account","annual_statement"]);
  for(const report of SOLO_REPORTS){
   const result=buildSoloReport({reportId:report.id,period:{type:report.id==="annual_statement"?"annual":"monthly",year:2026,month:11}},source);
   expect(result.report.title).toBe(report.name);
   expect(result.report.tables.length).toBeGreaterThan(0);
   expect(result.archive.shouldArchiveImmediately).toBe(false);
   expect(result.archive.version).toBeNull();
  }
 });
 it("uses report-specific headline metrics and supplies a visual data series for every report",()=>{
  const trading=buildSoloReport({reportId:"trading_closed",period:{type:"monthly",year:2026,month:11}},source);
  expect(trading.report.summary.map((item:any)=>item.label)).toContain("Closed positions");
  expect(trading.report.summary.map((item:any)=>item.label)).not.toContain("Holdings");
  const transactions=buildSoloReport({reportId:"transactions_cash_flow",period:{type:"monthly",year:2026,month:11}},source);
  expect(transactions.report.summary.map((item:any)=>item.label)).toContain("Transactions");
  expect(transactions.report.tables.find((item:any)=>item.title==="Monthly cash flow")?.rows).toHaveLength(1);
  const annual=buildSoloReport({reportId:"annual_statement",period:{type:"annual",year:2026}},source);
  expect(annual.report.tables.some((item:any)=>item.title==="Portfolio growth")).toBe(true);
 });
 it("uses period-end ledger holdings for historical allocation instead of current allocation",()=>{
  const historical={...source,ledger:{...source.ledger,holdings:[{id:"historic",snapshot_date:"2026-11-30",account_id:"a1",symbol:"XYZ",asset_type:"ETF",market_value:500,cost_basis:400,unrealized_gain_loss:100}]}};
  const result=buildSoloReport({reportId:"portfolio_summary",period:{type:"monthly",year:2026,month:11}},historical);
  const allocation=result.report.tables.find((table:any)=>table.title==="Allocation");
  expect(allocation?.rows).toEqual([{type:"ETF",value:"$500.00",allocation:"100.00%"}]);
 });
 it("rejects incomplete or reversed custom ranges",()=>{
  expect(()=>periodRange({type:"custom",year:2026,start:"2026-11-01"})).toThrow("both");
  expect(()=>periodRange({type:"custom",year:2026,start:"2026-11-30",end:"2026-11-01"})).toThrow("valid");
 });
 it("deduplicates ledger activity and excludes paired internal transfers from contributions",()=>{
  const transfer={id:"transfer-out",trade_date:"2026-11-10",activity_type:"TRANSFER_OUT",amount:-500,account_id:"a1",account_name:"Main"};
  const adjusted={...source,ledger:{...source.ledger,activities:[...source.ledger.activities,source.ledger.activities[0],transfer,{...transfer,id:"transfer-in",activity_type:"TRANSFER_IN",amount:500,account_id:"a2",account_name:"Second"}]}};
  const result=buildSoloReport({reportId:"transactions_cash_flow",period:{type:"monthly",year:2026,month:11}},adjusted);
  const summary=result.report.tables.find((reportTable:any)=>reportTable.title==="Cash-flow summary");
  expect(summary?.rows).toContainEqual({metric:"Deposits",value:"$0.00"});
  expect(summary?.rows).toContainEqual({metric:"Withdrawals",value:"$0.00"});
  expect(summary?.rows).toContainEqual({metric:"Internal transfers excluded",value:1});
  expect(result.report.tables.find((reportTable:any)=>reportTable.title==="Transactions")?.rows.filter((row:any)=>row.record==="d")).toHaveLength(1);
 });
 it("calculates cash-flow-adjusted monthly risk only when ledger history is sufficient",()=>{
  const adjusted={...source,ledger:{...source.ledger,balances:[{id:"s",snapshot_date:"2026-08-31",total_value:1000,account_id:"a1"},{id:"o",snapshot_date:"2026-09-30",total_value:1100,account_id:"a1"},{id:"n",snapshot_date:"2026-10-31",total_value:1050,account_id:"a1"},{id:"d",snapshot_date:"2026-11-30",total_value:1200,account_id:"a1"}],activities:[]}};
  const result=buildSoloReport({reportId:"performance_risk",period:{type:"custom",year:2026,start:"2026-08-01",end:"2026-11-30"}},adjusted);
  const performance=result.report.tables.find((reportTable:any)=>reportTable.title==="Performance");
  expect(performance?.rows.find((row:any)=>row.metric==="Annualized volatility")?.value).not.toBe("Not available");
  expect(performance?.rows.find((row:any)=>row.metric==="Maximum drawdown")?.value).toMatch(/%$/);
  expect(result.report.tables.find((reportTable:any)=>reportTable.title==="Monthly performance")?.rows).toHaveLength(3);
 });
 it("supports multiple account filters without leaking unselected ledger values",()=>{
  const adjusted={...source,ledger:{...source.ledger,balances:[...source.ledger.balances,{id:"x",snapshot_date:"2026-11-30",total_value:9000,account_id:"a2",account_name:"Other"}],holdings:[{id:"a1h",snapshot_date:"2026-11-30",account_id:"a1",symbol:"ABC",asset_type:"Common Stock",market_value:1400},{id:"a2h",snapshot_date:"2026-11-30",account_id:"a2",symbol:"SECRET",asset_type:"Option",market_value:9000}]}};
  const result=buildSoloReport({reportId:"portfolio_summary",period:{type:"monthly",year:2026,month:11},accountIds:["a1"]},adjusted);
  expect(result.report.summary.find((item:any)=>item.label==="Latest value")?.value).toBe("$1,400.00");
  expect(result.report.tables.find((reportTable:any)=>reportTable.title==="Holdings")?.rows.some((row:any)=>row.symbol==="SECRET")).toBe(false);
 });
 it("does not substitute current holdings or false zero values into missing history",()=>{
  const result=buildSoloReport({reportId:"portfolio_summary",period:{type:"monthly",year:2020,month:1}},source);
  expect(result.report.summary.find((item:any)=>item.label==="Days of saved history")?.value).toBe(0);
  expect(result.report.summary.find((item:any)=>item.label==="Opening value")?.value).toBe("Not available");
  expect(result.report.summary.find((item:any)=>item.label==="Latest value")?.value).toBe("Not available");
  expect(result.report.tables.find((reportTable:any)=>reportTable.title==="Holdings")?.rows).toHaveLength(0);
 });
});
