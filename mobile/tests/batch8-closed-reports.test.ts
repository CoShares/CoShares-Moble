import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,expect,it} from "vitest";
import {closedDateRange,closedPositionCounts,closedPositionMembers,filterClosedPositions,type CircleClosedPosition} from "../src/features/circle/closed-positions";
import {buildCircleReport,type CircleReportSources} from "../src/features/circle/reporting";

// Batch 8 workstream C: closed positions expand screen + reports
// correctness. Keondre regression: Circle Performance showed only the one
// member sharing all four holding switches; now it aggregates everyone,
// each field including only members who share it.

const row=(index:number,over:Partial<CircleClosedPosition>={}):CircleClosedPosition=>({member_name:index%2?"Blair":"Alex",member_id:index%2?"u2":"u1",position_key:`p-${index}`,symbol:index%3?"AAA":"ZZZ",security_name:"Co",asset_type:"Stock",quantity:1,cost_basis:100,proceeds:110,short_term_gain_loss:null,long_term_gain_loss:null,total_gain_loss:index%2?50:-25,return_pct:5,open_date:"2026-01-01",close_date:`2026-${String(1+(index%12)).padStart(2,"0")}-15`,is_viewer:false,...over} as CircleClosedPosition);
const rows240=Array.from({length:240},(_,index)=>row(index));
const now=new Date("2026-12-20T12:00:00");

describe("closed positions expand filters",()=>{
 it("240 rows: winners/losers/all counts and filtering",()=>{
  expect(closedPositionCounts(rows240)).toEqual({total:240,winners:120,losers:120,unclassified:0});
  expect(filterClosedPositions(rows240,{outcome:"winners",query:"",memberId:"all",preset:"all",now})).toHaveLength(120);
  expect(filterClosedPositions(rows240,{outcome:"losers",query:"",memberId:"all",preset:"all",now})).toHaveLength(120);
  expect(filterClosedPositions(rows240,{outcome:"all",query:"",memberId:"all",preset:"all",now})).toHaveLength(240);
 });
 it("ticker search, member filter, and newest-first sort",()=>{
  expect(filterClosedPositions(rows240,{outcome:"all",query:"zzz",memberId:"all",preset:"all",now})).toHaveLength(80);
  expect(filterClosedPositions(rows240,{outcome:"all",query:"",memberId:"u1",preset:"all",now})).toHaveLength(120);
  expect(closedPositionMembers(rows240)).toEqual([{id:"u1",name:"Alex"},{id:"u2",name:"Blair"}]);
  const sorted=filterClosedPositions(rows240,{outcome:"all",query:"",memberId:"all",preset:"all",now});
  expect(sorted[0].close_date).toBe("2026-12-15");
 });
 it("date presets and custom range",()=>{
  expect(filterClosedPositions(rows240,{outcome:"all",query:"",memberId:"all",preset:"30d",now}).every(item=>item.close_date!>="2026-11-21")).toBe(true);
  expect(filterClosedPositions(rows240,{outcome:"all",query:"",memberId:"all",preset:"ytd",now})).toHaveLength(240);
  expect(filterClosedPositions(rows240,{outcome:"all",query:"",memberId:"all",preset:"custom",customStart:"2026-03-01",customEnd:"2026-03-31",now})).toHaveLength(20);
  expect(closedDateRange("custom",now,"2026-03-31","2026-03-01").valid).toBe(false);
  expect(filterClosedPositions([row(1,{close_date:null})],{outcome:"all",query:"",memberId:"all",preset:"30d",now})).toHaveLength(0);
 });
 it("gain/loss not shared: row stays in all, never classified",()=>{
  const hidden=row(1,{total_gain_loss:null,return_pct:null});
  expect(closedPositionCounts([hidden])).toEqual({total:1,winners:0,losers:0,unclassified:1});
  expect(filterClosedPositions([hidden],{outcome:"all",query:"",memberId:"all",preset:"all",now})).toHaveLength(1);
  expect(filterClosedPositions([hidden],{outcome:"winners",query:"",memberId:"all",preset:"all",now})).toHaveLength(0);
  expect(filterClosedPositions([hidden],{outcome:"losers",query:"",memberId:"all",preset:"all",now})).toHaveLength(0);
 });
 it("expand screen is a virtualized full-screen modal wired from the hub",()=>{
  const modal=readFileSync(resolve(process.cwd(),"src/components/circle/ClosedPositionsModal.tsx"),"utf8");
  const hub=readFileSync(resolve(process.cwd(),"src/components/circle/CircleWorkspace.tsx"),"utf8");
  expect(modal).toContain("FlatList");
  expect(modal).toContain("initialNumToRender");
  expect(modal).toContain("windowSize");
  expect(modal).toContain('height="100%"'); // full-height CoSharesSheet (Batch 19)
  expect(modal).toContain("Winners");
  expect(modal).toContain("Search ticker or member");
  expect(hub).toContain("Expand · view all");
  expect(hub).toContain("ClosedPositionsModal");
  expect(hub).toContain("slice(0,10)");
 });
});

const allOn={open_holdings:true,position_details:true,closed_positions:true,cash_balance:true,gain_loss:true,performance:true};
const member=(id:string,name:string)=>({id:`m-${id}`,user_id:id,user_name:name,user_email:`${id}@example.com`,role_in_circle:"member",membership_status:"active",joined_date:"2026-01-01"});
// u1 shares everything (the old Keondre-only survivor); u2 hides Gain/Loss;
// u3 hides Position Details. All three must appear in Circle Performance.
const sources:CircleReportSources={
 members:[member("u1","Keondre"),member("u2","Blair"),member("u3","Casey")] as never,
 ideas:[],watchlists:[],feeds:[],tasks:{tasks:[],assignments:[],messages:[],unread:0,can_manage:false,me_id:"u1"} as never,
 holdings:[
  {memberId:"u1",security:"AAA",assetType:"Stock",shares:10,marketValue:1000,costBasis:800,unrealizedGainLoss:200,returnPct:25,valuationDate:"2026-12-19",privacy_categories:allOn},
  {memberId:"u2",security:"BBB",assetType:"Stock",shares:10,marketValue:2000,costBasis:1500,unrealizedGainLoss:500,returnPct:33.3,valuationDate:"2026-12-19",privacy_categories:{...allOn,gain_loss:false}},
  {memberId:"u3",security:"CCC",assetType:"Stock",shares:10,marketValue:4000,costBasis:3000,unrealizedGainLoss:1000,returnPct:44.4,valuationDate:"2026-12-19",privacy_categories:{...allOn,position_details:false}},
  {memberId:"u2",security:"SPAXX",assetType:"Money Market",isCash:true,shares:700,marketValue:700,costBasis:700,unrealizedGainLoss:0,returnPct:null,valuationDate:"2026-12-19",privacy_categories:{...allOn,gain_loss:false,cash_balance:false}},
 ],
 closedPositions:[{memberId:"u2",symbol:"OLD",closeDate:"2026-12-10",quantity:5,costBasis:100,proceeds:160,totalGainLoss:60,returnPct:60,privacy_categories:{...allOn,gain_loss:false}}],
 cash:[{memberId:"u1",cashBalance:300,privacy_categories:allOn},{memberId:"u2",cashBalance:700,privacy_categories:{...allOn,cash_balance:false}}],
 performanceRows:[
  {memberId:"u1",totalValue:1300,costBasis:800,gainLoss:200,returnPct:25,privacy_categories:allOn},
  {memberId:"u2",totalValue:2700,costBasis:1500,gainLoss:500,returnPct:10,privacy_categories:{...allOn,gain_loss:false}},
  {memberId:"u3",totalValue:4000,costBasis:3000,gainLoss:1000,returnPct:20,privacy_categories:{...allOn,position_details:false}},
 ],
 transactions:[],
};
const input={period:"30d" as const,comparison:"none" as const,now:new Date("2026-12-20T12:00:00")};

describe("reports correctness",()=>{
 it("Circle Performance aggregates all members and ignores any member selection",()=>{
  const report=buildCircleReport({...input,reportId:"circle_performance",memberIds:["u1"]},sources);
  // Market value: u1+u2 share position details (u3 hid them, SPAXX hidden).
  expect(report.summary.find(item=>item.label==="Portfolio value")?.value).toBe("$3,000");
  // Gain: u1+u3 share gain/loss (u2 hid it).
  expect(report.summary.find(item=>item.label==="Unrealized gain / loss")?.value).toBe("$1,200");
  // Return: average of all three performance sharers.
  expect(report.summary.find(item=>item.label==="Average member return")?.value).toBe("18.3%");
  expect(report.summary.find(item=>item.label==="Shared cash balance")?.value).toBe("$300");
  expect(report.summary.find(item=>item.label==="Members in scope")?.value).toBe("3");
  expect(report.summary.find(item=>item.label==="Members represented")?.value).toBe("3");
  const memberTable=report.tables.find(table=>table.title==="Member portfolio comparison")!;
  expect(memberTable.rows.map(item=>item.member).sort()).toEqual(["Blair","Casey","Keondre"]);
  const blair=memberTable.rows.find(item=>item.member==="Blair")!;
  expect(blair.value).toBe("$2,000");expect(blair.gain).toBeNull();expect(blair.cash).toBeNull();expect(blair.return).toBe("10.0%");
  const casey=memberTable.rows.find(item=>item.member==="Casey")!;
  expect(casey.value).toBeNull();expect(casey.gain).toBe("$1,000");
  expect(JSON.stringify(report)).not.toContain("SPAXX");
 });
 it("Member Performance defaults to all and narrows to the picker",()=>{
  const all=buildCircleReport({...input,reportId:"member_performance",memberIds:[]},sources);
  expect(all.summary.find(item=>item.label==="Members in scope")?.value).toBe("3");
  const picked=buildCircleReport({...input,reportId:"member_performance",memberIds:["u2"]},sources);
  expect(picked.summary.find(item=>item.label==="Members in scope")?.value).toBe("1");
  expect(picked.summary.find(item=>item.label==="Portfolio value")?.value).toBe("$2,000");
  expect(picked.summary.some(item=>item.label==="Unrealized gain / loss")).toBe(false);
  expect(picked.tables[0].rows.map(item=>item.member)).toEqual(["Blair"]);
 });
 it("period and comparison controls keep working",()=>{
  const report=buildCircleReport({...input,reportId:"circle_performance",memberIds:[],comparison:"prior_period"},sources);
  expect(report.tables[0].title).toBe("Period comparison");
  const custom=buildCircleReport({...input,reportId:"member_performance",memberIds:[],period:"custom",custom:{start:"2026-12-01",end:"2026-12-20"}},sources);
  expect(custom.period.label).toBe("2026-12-01 – 2026-12-20");
  const sinceJoining=buildCircleReport({...input,reportId:"circle_performance",memberIds:["u1"],period:"since_joining"},sources);
  expect(sinceJoining.tables[0].title).toBe("Since-joining ledger coverage");
  expect(sinceJoining.tables[0].rows).toHaveLength(3);
 });
 const denials:[string,string,string[],string[]][]=[
  ["open_holdings","open_holdings",["BBB"],["AAA"]],
  ["position_details","position_details",["$2,000","$1,500"],["BBB","$500"]],
  ["closed_positions","closed_positions",["OLD"],["BBB"]],
  ["cash_balance","cash_balance",["SPAXX","$700"],["BBB"]],
  ["gain_loss","gain_loss",["$500"],["BBB","$2,000"]],
  ["performance","performance",["33.3%"],["BBB","$500"]],
 ];
 for(const [category,key,absent,present] of denials){
  it(`${category} denied for one member: its values absent, member still reported`,()=>{
   const cats={...allOn,[key]:false};
   const scoped:CircleReportSources={...sources,
    holdings:sources.holdings.map(item=>item.memberId==="u2"?{...item,privacy_categories:cats}:item),
    closedPositions:sources.closedPositions!.map(item=>({...item,privacy_categories:cats})),
    cash:sources.cash!.map(item=>item.memberId==="u2"?{...item,privacy_categories:cats}:item),
    performanceRows:sources.performanceRows!.map(item=>item.memberId==="u2"?{...item,privacy_categories:cats}:item)};
   const json=JSON.stringify(buildCircleReport({...input,reportId:"circle_performance",memberIds:[]},scoped));
   for(const sentinel of absent)expect(json,sentinel).not.toContain(sentinel);
   for(const sentinel of present)expect(json,sentinel).toContain(sentinel);
   expect(json).toContain("Blair");
  });
 }
 it("studio: no picker for Circle Performance, all members selectable otherwise",()=>{
  const studio=readFileSync(resolve(process.cwd(),"src/components/circle/CircleReportStudio.tsx"),"utf8");
  expect(studio).toContain('showMemberPicker=reportId!=="circle_performance"');
  expect(studio).toContain("selectableMembers=members");
  expect(studio).toContain('memberIds:reportId==="circle_performance"?[]:memberIds');
  expect(studio).not.toContain("holdingReportAuthorized");
  expect(studio).not.toContain("financialMemberIds");
 });
});
