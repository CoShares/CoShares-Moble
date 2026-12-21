import type {CoSharesModels} from "@/models";

// Batch 8: full-screen shared closed positions. Rows arrive only from the
// gated getCircleSharedData DTO (normalizer already discarded denied
// values; the hub re-checks closed_positions before handing rows here), so
// filtering is pure presentation over privacy-authorized data. A row whose
// Gain/Loss is not shared has total_gain_loss null: it stays in "all" and
// is never classified winner/loser from a value the member hid.
export type CircleClosedPosition=CoSharesModels["circleSharedData"]["sharedClosedPositions"][number];
export type ClosedOutcome="all"|"winners"|"losers";
export type ClosedDatePreset="all"|"30d"|"90d"|"ytd"|"1y"|"custom";
export type ClosedSort="date_desc"|"date_asc"|"return_desc"|"return_asc"|"gain_desc"|"gain_asc";
export type ClosedPositionFilters={outcome:ClosedOutcome;query:string;memberId:string;preset:ClosedDatePreset;customStart?:string;customEnd?:string;sort?:ClosedSort;now?:Date};
export type ClosedFilterState={outcome:ClosedOutcome;query:string;memberId:string;preset:ClosedDatePreset;customStart:string;customEnd:string;sort:ClosedSort};
export const CLOSED_DATE_PRESETS:{id:ClosedDatePreset;label:string}[]=[{id:"all",label:"All time"},{id:"30d",label:"30D"},{id:"90d",label:"90D"},{id:"ytd",label:"YTD"},{id:"1y",label:"1Y"},{id:"custom",label:"Custom"}];
export const CLOSED_SORTS:{id:ClosedSort;label:string}[]=[{id:"date_desc",label:"Newest first"},{id:"date_asc",label:"Oldest first"},{id:"return_desc",label:"Return % high"},{id:"return_asc",label:"Return % low"},{id:"gain_desc",label:"Gain $ high"},{id:"gain_asc",label:"Gain $ low"}];
// Batch 9 fix 3: filter ladder order (Derrick screenshot) — members first,
// then winners/losers/all, then date range; sort sits under the ladder.
// The modal renders its sections by mapping this constant, so the screen
// order cannot drift from the tested order.
export const CLOSED_FILTER_LADDER=[{id:"member",label:"Member"},{id:"outcome",label:"Result"},{id:"date",label:"Date range"},{id:"sort",label:"Sort by"}] as const;
export type ClosedFilterSection=typeof CLOSED_FILTER_LADDER[number]["id"];
export const DEFAULT_CLOSED_FILTERS:ClosedFilterState={outcome:"all",query:"",memberId:"all",preset:"all",customStart:"",customEnd:"",sort:"date_desc"};
export const resetClosedFilters=():ClosedFilterState=>({...DEFAULT_CLOSED_FILTERS});
export function closedFiltersActive(state:ClosedFilterState){
 const d=DEFAULT_CLOSED_FILTERS;
 return state.outcome!==d.outcome||state.query.trim()!==""||state.memberId!==d.memberId||state.preset!==d.preset||state.customStart!==""||state.customEnd!==""||state.sort!==d.sort;
}

const parseDay=(value:string|null|undefined)=>{const match=value&&/^(\d{4})-(\d{2})-(\d{2})/.exec(value);if(!match)return null;const date=new Date(Number(match[1]),Number(match[2])-1,Number(match[3]));return Number.isNaN(date.getTime())?null:date;};
export function closedDateRange(preset:ClosedDatePreset,now=new Date(),customStart="",customEnd=""):{start:Date|null;end:Date|null;valid:boolean}{
 const end=new Date(now);end.setHours(23,59,59,999);
 if(preset==="all")return {start:null,end:null,valid:true};
 if(preset==="custom"){const start=parseDay(customStart),customEndDate=parseDay(customEnd);if(!start||!customEndDate||start>customEndDate)return {start:null,end:null,valid:false};customEndDate.setHours(23,59,59,999);return {start,end:customEndDate,valid:true};}
 const start=new Date(end);
 if(preset==="30d")start.setDate(start.getDate()-29);
 else if(preset==="90d")start.setDate(start.getDate()-89);
 else if(preset==="1y")start.setFullYear(start.getFullYear()-1),start.setDate(start.getDate()+1);
 else start.setMonth(0,1);
 start.setHours(0,0,0,0);
 return {start,end,valid:true};
}
export function filterClosedPositions(rows:CircleClosedPosition[],filters:ClosedPositionFilters){
 const query=filters.query.trim().toLowerCase(),range=closedDateRange(filters.preset,filters.now??new Date(),filters.customStart,filters.customEnd);
 const filtered=rows.filter(item=>{
  if(filters.memberId!=="all"&&item.member_id!==filters.memberId)return false;
  if(query&&!`${item.symbol} ${item.security_name} ${item.member_name}`.toLowerCase().includes(query))return false;
  if(filters.outcome==="winners"&&!(item.total_gain_loss!=null&&item.total_gain_loss>0))return false;
  if(filters.outcome==="losers"&&!(item.total_gain_loss!=null&&item.total_gain_loss<0))return false;
  if(range.start||range.end){const closed=parseDay(item.close_date);if(!closed)return false;if(range.start&&closed<range.start)return false;if(range.end&&closed>range.end)return false;}
  return true;
 });
 return sortClosedPositions(filtered,filters.sort??"date_desc");
}
// Sort reads only the shared value for its key: gain $ sorts on
// total_gain_loss alone (never inferred from proceeds/cost or return %),
// return % on return_pct alone. Rows without that shared value — and rows
// without a close date on date sorts — always land last, in both
// directions, ordered among themselves by the newest-first tie-break.
export function sortClosedPositions(rows:CircleClosedPosition[],sort:ClosedSort="date_desc"){
 const tie=(a:CircleClosedPosition,b:CircleClosedPosition)=>(b.close_date??"").localeCompare(a.close_date??"")||a.symbol.localeCompare(b.symbol)||a.member_name.localeCompare(b.member_name);
 const value=(item:CircleClosedPosition)=>sort.startsWith("return")?item.return_pct:item.total_gain_loss;
 return [...rows].sort((a,b)=>{
  if(sort.startsWith("date")){
   if(!a.close_date||!b.close_date)return a.close_date?-1:b.close_date?1:tie(a,b);
   const order=a.close_date.localeCompare(b.close_date);
   return (sort==="date_desc"?-order:order)||tie(a,b);
  }
  const av=value(a),bv=value(b);
  if(av==null||bv==null)return av!=null?-1:bv!=null?1:tie(a,b);
  return (sort.endsWith("desc")?bv-av:av-bv)||tie(a,b);
 });
}
export function closedPositionCounts(rows:CircleClosedPosition[]){
 let winners=0,losers=0,unclassified=0;
 for(const item of rows){if(item.total_gain_loss==null||item.total_gain_loss===0)unclassified++;else if(item.total_gain_loss>0)winners++;else losers++;}
 return {total:rows.length,winners,losers,unclassified};
}
export function closedPositionMembers(rows:CircleClosedPosition[]){
 const map=new Map<string,string>();
 for(const item of rows)if(item.member_id)map.set(item.member_id,item.member_name||"Circle member");
 return [...map].map(([id,name])=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name));
}
