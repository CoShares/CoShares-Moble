import {hasPlaceholderPerformanceRows} from "../features/circle/comparison";
import {approvedContributionSum} from "../features/club/contributions";
type RecordLike=Record<string,any>;

function object(value:unknown):RecordLike|undefined{return value&&typeof value==="object"&&!Array.isArray(value)?value as RecordLike:undefined;}
function positive(value:unknown){return typeof value==="number"&&Number.isFinite(value)&&value!==0;}

function dashboardState(value:unknown){
 const root=object(value),directory=object(root?.dashboard);
 if(!root||!directory||!Array.isArray(directory.clubs)||!Array.isArray(directory.circles))return undefined;
 const populated=directory.clubs.length>0||directory.circles.length>0||[root.soloPortfolioValue,root.clubIndividualValue,root.totalValue,root.activeClubs,root.activeCircles,root.networkSize].some(positive);
 return {populated};
}

function bootstrapState(value:unknown){
 const root=object(value);
 if(!root||!Array.isArray(root.environments))return undefined;
 return {populated:root.environments.length>0};
}

function soloPortfolioState(value:unknown){
 const root=object(value),performance=object(root?.performance),holdings=object(root?.holdings);
 if(!root||!performance||!Array.isArray(root.balances)||!holdings||typeof holdings.total!=="number")return undefined;
 const populated=root.balances.length>0||holdings.total>0||[performance.portfolioValue,performance.totalCost,performance.totalGain].some(positive);
 return {populated};
}

// Batch 8 reload flakiness: Circle reads were outside snapshot protection,
// so an intermittent empty success shell (zero performance rows, no circle,
// no privacy record) overwrote verified data on reload and only a second
// reload brought it back. These three Circle shapes get the same rule as
// the daily snapshots. A legitimate update still lands: members unsharing
// keeps their performance rows (rows received > 0), and an all-off privacy
// record is still a record — only the empty shell is rejected.
const SHARED_ARRAYS=["sharedHoldings","sharedActivities","sharedAllocations","sharedPerformance","sharedClosedPositions","sharedCash"];
function circleSharedDataState(value:unknown){
 const root=object(value);
 if(!root||root.section!=="shared_data"||!SHARED_ARRAYS.every(key=>Array.isArray(root[key])))return undefined;
 const populated=SHARED_ARRAYS.some(key=>root[key].length>0)||(typeof root.performance_rows_received==="number"&&root.performance_rows_received>0);
 // Batch 9 fix 4: a partial payload (sharing rows with uncomputed 0%
 // placeholders) is not verified data. It retries inside the load and
 // never overwrites a verified snapshot; only a payload confirmed stable
 // across the re-reads (performance_confirmed) may land.
 const partial=root.performance_confirmed!==true&&hasPlaceholderPerformanceRows(root.sharedPerformance);
 return {populated:populated&&!partial};
}
function circleOverviewState(value:unknown){
 const root=object(value);
 if(!root||!("circle" in root)&&root.section!=="overview")return undefined;
 return {populated:typeof object(root.circle)?.id==="string"&&object(root.circle)?.id!==""};
}
function circlePrivacyState(value:unknown){
 const root=object(value);
 if(!root||!("privacy" in root)&&root.section!=="privacy")return undefined;
 const privacy=object(root.privacy);
 return {populated:Boolean(privacy&&(privacy.id||privacy.user_id||Object.keys(privacy).length>0))};
}
const CIRCLE_INSPECTORS=[circleSharedDataState,circleOverviewState,circlePrivacyState];
/** True when a Circle read succeeded with an empty shell instead of data. */
export function isCircleEmptyShell(value:unknown){
 return CIRCLE_INSPECTORS.some(inspect=>{const state=inspect(value);return state!==undefined&&!state.populated;});
}
/** Cold-start determinism (Batch 8): a first load that returns an empty
 * shell retries inside the same load instead of rendering blank until the
 * next reload. Errors still throw to React Query; a shell that persists
 * through every attempt is returned as-is so honest empty states render. */
export async function retryEmptyShell<T>(fetch:()=>Promise<T>,isShell:(value:T)=>boolean,options:{attempts?:number;delayMs?:number;sleep?:(ms:number)=>Promise<void>}={}):Promise<T>{
 const attempts=options.attempts??3,delayMs=options.delayMs??700,sleep=options.sleep??((ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms)));
 let value=await fetch();
 for(let attempt=1;attempt<attempts&&isShell(value);attempt++){await sleep(delayMs*attempt);value=await fetch();}
 return value;
}


// Batch 18: Club contributions had no snapshot protection, so a
// partial/empty contributions payload (shared-cursor paging, the
// 200/100 server caps, an empty shell) overwrote verified fuller data
// and the next reload flipped totals back. Guard: once a contributions
// payload with loaded manual records is verified, a later payload for
// the same Club never replaces it when it is an empty/partial shell —
// records not loaded, zero records, materially fewer records with a
// lower approved total, or an incomplete-history payload with fewer
// records. A legitimate small change still lands (a refund deleting
// one manual row, a draft removed with the approved total intact), and
// equal/fuller payloads always land, so the guard cannot freeze data.
function clubContributionsState(value:unknown){
 const root=object(value),contributions=object(root?.contributions),club=object(root?.club);
 if(!root||!contributions||!Array.isArray(contributions.items)||typeof club?.id!=="string"||!club.id)return undefined;
 const items=contributions.items as any[];
 return {
  clubId:club.id,
  recordsLoaded:contributions.recordsLoaded===true,
  count:items.length,
  approvedTotal:typeof contributions.total==="number"?contributions.total:approvedContributionSum(items as never),
  incomplete:contributions.historyMayBeIncomplete===true,
 };
}
function preserveClubContributions(previous:unknown,next:unknown):boolean{
 const before=clubContributionsState(previous);
 if(!before||!before.recordsLoaded||before.count===0)return false;
 const after=clubContributionsState(next);
 if(!after)return true; // shell without the contributions shape
 if(after.clubId!==before.clubId)return false;
 if(!after.recordsLoaded)return true;
 if(after.count===0)return true;
 if(after.incomplete&&!before.incomplete&&after.count<before.count)return true;
 if(after.count<before.count*0.9&&after.approvedTotal<before.approvedTotal)return true;
 return false;
}

/** Keep a last verified populated snapshot when an intermittent backend read
 * returns an all-zero/empty shell. This is intentionally limited to the
 * authoritative daily snapshot shapes, the three Circle ledger shapes, and
 * the Club contributions shape (row-count/approved-total guard above);
 * ordinary empty lists still update. Errors never reach here — React Query
 * keeps the last data on error — so verified data survives both. */
export function preserveVerifiedSnapshot(previous:unknown,next:unknown){
 if(preserveClubContributions(previous,next))return previous;
 for(const inspect of [dashboardState,bootstrapState,soloPortfolioState,...CIRCLE_INSPECTORS]){
  const before=inspect(previous),after=inspect(next);
  if(before?.populated&&after&&!after.populated)return previous;
 }
 return next;
}

