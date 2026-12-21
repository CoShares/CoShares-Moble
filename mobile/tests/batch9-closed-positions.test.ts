import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,expect,it} from "vitest";
import {CLOSED_FILTER_LADDER,CLOSED_SORTS,DEFAULT_CLOSED_FILTERS,closedFiltersActive,closedPositionCounts,filterClosedPositions,resetClosedFilters,sortClosedPositions,type CircleClosedPosition,type ClosedFilterState} from "../src/features/circle/closed-positions";

// Batch 9 fix 3: closed-positions full screen — filter ladder order,
// sort control, reset, and hidden-gain rows staying last/unclassified.

const row=(symbol:string,over:Partial<CircleClosedPosition>={}):CircleClosedPosition=>({member_name:"Alex",member_id:"u1",position_key:symbol,symbol,security_name:"Co",asset_type:"Stock",quantity:1,cost_basis:100,proceeds:110,short_term_gain_loss:null,long_term_gain_loss:null,total_gain_loss:10,return_pct:10,open_date:"2026-01-01",close_date:"2026-06-15",is_viewer:false,...over} as CircleClosedPosition);
const now=new Date("2026-12-20T12:00:00");
const symbols=(rows:CircleClosedPosition[])=>rows.map(item=>item.symbol);
// HIDE shares no Gain/Loss and no Performance, but its proceeds/cost would
// imply a gain — sorting/filtering must never use that implication.
const mixed=[
 row("MID",{close_date:"2026-06-15",total_gain_loss:50,return_pct:5}),
 row("TOP",{close_date:"2026-03-15",total_gain_loss:300,return_pct:30}),
 row("LOW",{close_date:"2026-09-15",total_gain_loss:-80,return_pct:-8,member_name:"Blair",member_id:"u2"}),
 row("HIDE",{close_date:"2026-12-15",total_gain_loss:null,return_pct:null,cost_basis:100,proceeds:999,member_name:"Blair",member_id:"u2"}),
 row("ZERO",{close_date:null,total_gain_loss:0,return_pct:0}),
];

describe("closed positions filter ladder",()=>{
 it("ladder order is member, result, date range, sort",()=>{
  expect(CLOSED_FILTER_LADDER.map(section=>section.id)).toEqual(["member","outcome","date","sort"]);
  expect(CLOSED_FILTER_LADDER.map(section=>section.label)).toEqual(["Member","Result","Date range","Sort by"]);
  expect(CLOSED_SORTS.map(sort=>sort.id)).toEqual(["date_desc","date_asc","return_desc","return_asc","gain_desc","gain_asc"]);
 });
 it("modal renders sections from the ladder, wraps chips, and gates reset on active filters",()=>{
  const modal=readFileSync(resolve(process.cwd(),"src/components/circle/ClosedPositionsModal.tsx"),"utf8");
  expect(modal).toContain("CLOSED_FILTER_LADDER.map");
  expect(modal).toContain('flexWrap:"wrap"');
  expect(modal).not.toContain("horizontal");
  expect(modal).toContain("closedFiltersActive(filters)");
  expect(modal).toContain("active?<Pressable");
  expect(modal).toContain("resetClosedFilters()");
  expect(modal.indexOf("Search ticker or member")).toBeLessThan(modal.indexOf("CLOSED_FILTER_LADDER.map"));
 });
});

describe("closed positions sorting",()=>{
 it("date newest/oldest, missing close date last in both",()=>{
  expect(symbols(sortClosedPositions(mixed,"date_desc"))).toEqual(["HIDE","LOW","MID","TOP","ZERO"]);
  expect(symbols(sortClosedPositions(mixed,"date_asc"))).toEqual(["TOP","MID","LOW","HIDE","ZERO"]);
  expect(symbols(sortClosedPositions(mixed))).toEqual(symbols(sortClosedPositions(mixed,"date_desc")));
 });
 it("return % high/low, rows without shared return last in both",()=>{
  expect(symbols(sortClosedPositions(mixed,"return_desc"))).toEqual(["TOP","MID","ZERO","LOW","HIDE"]);
  expect(symbols(sortClosedPositions(mixed,"return_asc"))).toEqual(["LOW","ZERO","MID","TOP","HIDE"]);
 });
 it("gain $ high/low over shared gain only, hidden-gain rows last in both",()=>{
  expect(symbols(sortClosedPositions(mixed,"gain_desc"))).toEqual(["TOP","MID","ZERO","LOW","HIDE"]);
  expect(symbols(sortClosedPositions(mixed,"gain_asc"))).toEqual(["LOW","ZERO","MID","TOP","HIDE"]);
  // A shared return % does not rescue a hidden gain $ into the ranking.
  const returnOnly=row("RETONLY",{total_gain_loss:null,return_pct:99,close_date:"2026-12-19"});
  expect(symbols(sortClosedPositions([...mixed,returnOnly],"gain_desc")).slice(-2)).toEqual(["RETONLY","HIDE"]);
  expect(symbols(sortClosedPositions([...mixed,returnOnly],"return_desc"))[0]).toBe("RETONLY");
 });
 it("does not mutate the input rows",()=>{
  const input=[...mixed];
  sortClosedPositions(input,"gain_asc");
  expect(symbols(input)).toEqual(symbols(mixed));
 });
});

describe("closed positions reset state",()=>{
 it("defaults are all/all-members/all-time/newest with empty search and custom dates",()=>{
  expect(resetClosedFilters()).toEqual({outcome:"all",query:"",memberId:"all",preset:"all",customStart:"",customEnd:"",sort:"date_desc"});
  expect(closedFiltersActive(resetClosedFilters())).toBe(false);
 });
 it("reset returns a fresh copy, never the shared default object",()=>{
  const state=resetClosedFilters();
  state.query="AAA";state.sort="gain_desc";
  expect(DEFAULT_CLOSED_FILTERS.query).toBe("");
  expect(resetClosedFilters()).not.toBe(state);
  expect(closedFiltersActive(resetClosedFilters())).toBe(false);
 });
 it("any single change from defaults counts as active",()=>{
  const changes:Partial<ClosedFilterState>[]=[{query:"aaa"},{memberId:"u2"},{outcome:"winners"},{preset:"90d"},{preset:"custom",customStart:"2026-01-01",customEnd:"2026-02-01"},{customStart:"2026-01-01"},{sort:"gain_asc"}];
  for(const change of changes)expect(closedFiltersActive({...resetClosedFilters(),...change}),JSON.stringify(change)).toBe(true);
  expect(closedFiltersActive({...resetClosedFilters(),query:"   "})).toBe(false);
 });
});

describe("closed positions filter combinations",()=>{
 it("hidden-gain row stays in all, unclassified, out of winners and losers",()=>{
  expect(closedPositionCounts(mixed)).toEqual({total:5,winners:2,losers:1,unclassified:2});
  const base={query:"",memberId:"all",preset:"all" as const,now};
  expect(symbols(filterClosedPositions(mixed,{...base,outcome:"all"}))).toContain("HIDE");
  expect(symbols(filterClosedPositions(mixed,{...base,outcome:"winners"}))).toEqual(["MID","TOP"]);
  expect(symbols(filterClosedPositions(mixed,{...base,outcome:"losers"}))).toEqual(["LOW"]);
 });
 it("member + outcome + date + search + sort combine, counts follow the filter",()=>{
  const rows=[...mixed,
   row("AAA",{member_name:"Blair",member_id:"u2",close_date:"2026-11-20",total_gain_loss:20,return_pct:2}),
   row("AAB",{member_name:"Blair",member_id:"u2",close_date:"2026-12-01",total_gain_loss:200,return_pct:20}),
   row("AAC",{member_name:"Blair",member_id:"u2",close_date:"2026-01-05",total_gain_loss:500,return_pct:50}),
   row("AAD",{member_name:"Alex",member_id:"u1",close_date:"2026-12-02",total_gain_loss:900,return_pct:90})];
  const filtered=filterClosedPositions(rows,{outcome:"winners",query:"aa",memberId:"u2",preset:"90d",sort:"gain_asc",now});
  expect(symbols(filtered)).toEqual(["AAA","AAB"]);
  expect(closedPositionCounts(filtered)).toEqual({total:2,winners:2,losers:0,unclassified:0});
  const byReturn=filterClosedPositions(rows,{outcome:"all",query:"",memberId:"u2",preset:"all",sort:"return_desc",now});
  expect(symbols(byReturn)).toEqual(["AAC","AAB","AAA","LOW","HIDE"]);
 });
 it("reset state reproduces the unfiltered newest-first list",()=>{
  const filtered=filterClosedPositions(mixed,{...resetClosedFilters(),now});
  expect(symbols(filtered)).toEqual(["HIDE","LOW","MID","TOP","ZERO"]);
  expect(closedPositionCounts(filtered)).toEqual(closedPositionCounts(mixed));
 });
});
