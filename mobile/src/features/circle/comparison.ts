export type CircleComparisonMode="benchmark"|"group";

export type CircleComparisonRow={
 member_id:string;
 member_name:string;
 member_email?:string;
 gain_loss_pct:number|null;
 show_performance:boolean;
 is_viewer?:boolean;
 admin_comparison_allowed?:boolean;
 member_privacy_authorized?:boolean;
 privacy_authorized?:boolean;
 privacy_categories?:{performance:boolean};
 total_value?:number|null;cost_basis?:number|null;gain_loss?:number|null;
};

export function circleComparisonMode(value:unknown):CircleComparisonMode{
 return typeof value==="string"&&value.trim().toLowerCase()==="group"?"group":"benchmark";
}

// Admin comparison setting (Derrick, Dec 19, 2026): the Circle admin picks
// Benchmark or Group for the whole Circle. The server field is
// circle.comparison_mode; comparison_enabled=false (or a mode of
// "off"/"disabled") means the admin turned comparison off. Anything
// missing or unknown defaults to Benchmark, enabled.
export function circleComparisonSetting(circle:{comparison_mode?:unknown;comparison_enabled?:unknown;admin_comparison_allowed?:unknown}|undefined|null):{mode:CircleComparisonMode;enabled:boolean}{
 const raw=typeof circle?.comparison_mode==="string"?circle.comparison_mode.trim().toLowerCase():"";
 const disabled=raw==="off"||raw==="disabled"||circle?.comparison_enabled===false||circle?.admin_comparison_allowed===false;
 return {mode:circleComparisonMode(raw),enabled:!disabled};
}

// A member counts only when they share performance: a finite Performance
// (%) plus the sharing switch on, with no explicit privacy denial. The
// viewer gets no exception — a member who has not shared is absent from
// the average and the ranking, never counted as zero. The shared-data
// DTO is already gated by each member's switches, so a legacy row
// carrying show_performance without the newer metadata still counts.
export function sharingPerformance(row:CircleComparisonRow){
 if(row.gain_loss_pct==null||!Number.isFinite(row.gain_loss_pct))return false;
 return row.show_performance===true&&row.privacy_authorized!==false&&row.member_privacy_authorized!==false&&row.privacy_categories?.performance!==false;
}

export function performanceAuthorized(row:CircleComparisonRow){
 return sharingPerformance(row);
}

export function groupComparisonAuthorized(row:CircleComparisonRow){
 return row.admin_comparison_allowed!==false&&sharingPerformance(row);
}

// One sharing set drives the average, the ranking, and every "of N" count:
// admin-denied rows are excluded from all three (Batch 6; previously the
// average counted rows the ranking excluded, overstating the denominator).
function sharingRows<T extends CircleComparisonRow>(rows:T[]):T[]{
 // Dedupe by member id AND email: the same member under a membership id
 // and a user id must never enter the numerator/denominator twice.
 const seen=new Set<string>(),result:T[]=[];
 for(const row of rows){
  const email=row.member_email?.trim().toLowerCase();
  if(!sharingPerformance(row)||row.admin_comparison_allowed===false||seen.has(row.member_id)||(email&&seen.has(email)))continue;
  seen.add(row.member_id);if(email)seen.add(email);result.push(row);
 }
 return result;
}

// Batch 9 fix 4: an interim getCircleSharedData payload can carry sharing
// rows whose Performance (%) is an uncomputed 0 placeholder (Derrick:
// own +14.37%, average +4.79% = 14.37/3, so the other two sharing rows
// summed to exactly zero; reload gave the true +9.88%). A sharing 0% is
// only trusted when corroborated (gain $0 with value == cost). An
// uncorroborated or internally inconsistent 0% marks the whole payload
// partial: it is re-read for confirmation and never replaces verified
// data, so the card holds the last verified average or its loading state
// instead of rendering an interim wrong average. A genuine 0% that is
// stable across the confirmation reads is accepted (performance_confirmed).
export function isPlaceholderPerformanceRow(row:CircleComparisonRow){
 if(!sharingPerformance(row)||row.gain_loss_pct!==0)return false;
 const gain=row.gain_loss,total=row.total_value,cost=row.cost_basis;
 if(typeof gain==="number"&&gain!==0)return true;
 if(typeof total==="number"&&typeof cost==="number")return total!==cost;
 return gain==null&&total==null&&cost==null;
}
export function hasPlaceholderPerformanceRows(rows:CircleComparisonRow[]){
 return rows.some(isPlaceholderPerformanceRow);
}

// Benchmark = simple average of Performance (%) across members who share
// performance. Nobody else is included or exposed.
export function circleAverageReturn(rows:CircleComparisonRow[]){
 const sharing=sharingRows(rows);
 return {returnPct:sharing.length?sharing.reduce((sum,row)=>sum+(row.gain_loss_pct as number),0)/sharing.length:null,memberCount:sharing.length};
}

export type RankedComparisonRow<T extends CircleComparisonRow>=T&{rank:number};

// Group ranking: sharing members only, highest Performance (%) first.
// Ties share a rank (1, 2, 2, 4). Non-sharing members are absent.
export function rankedComparisonRows<T extends CircleComparisonRow>(rows:T[]):RankedComparisonRow<T>[]{
 const sorted=sharingRows(rows).sort((a,b)=>(b.gain_loss_pct as number)-(a.gain_loss_pct as number)||a.member_name.localeCompare(b.member_name));
 let rank=0,previous:number|null=null;
 return sorted.map((row,index)=>{
  if(previous==null||row.gain_loss_pct!==previous){rank=index+1;previous=row.gain_loss_pct;}
  return {...row,rank};
 });
}

// Member ids that count as "sharing" for Portfolio Hub chips/counts:
// performance sharers only from performance rows, so a non-sharing member
// never appears as a chip or inflates the sharing count.
export function sharingPerformanceMemberIds(rows:CircleComparisonRow[]):Set<string>{
 return new Set(sharingRows(rows).map(row=>row.member_id));
}

export function isViewerRow(row:CircleComparisonRow,viewerId:string|undefined,viewerEmail?:string){
 return row.is_viewer===true||Boolean(viewerId&&row.member_id===viewerId)||Boolean(viewerEmail&&row.member_email&&row.member_email.toLowerCase()===viewerEmail.toLowerCase());
}

export type CircleComparisonSummary<T extends CircleComparisonRow>={
 mode:CircleComparisonMode;
 enabled:boolean;
 averagePct:number|null;
 sharingCount:number;
 ownPct:number|null;
 ownSharing:boolean;
 differencePp:number|null;
 rank:number|null;
 viewerMemberId:string|null;
 ranked:RankedComparisonRow<T>[];
 state:"ready"|"disabled"|"no_sharing_members"|"viewer_not_sharing";
};

// One summary drives both member views. Benchmark exposes only the
// viewer's own performance against the average; Group adds the ranked
// sharing list and the viewer's rank. Contributions never enter here.
export function circleComparisonSummary<T extends CircleComparisonRow>(rows:T[],setting:{mode:CircleComparisonMode;enabled:boolean},viewerId:string|undefined,viewerEmail?:string):CircleComparisonSummary<T>{
 const average=circleAverageReturn(rows),ranked=rankedComparisonRows(rows);
 const own=rows.find(row=>isViewerRow(row,viewerId,viewerEmail));
 const ownPct=own&&own.gain_loss_pct!=null&&Number.isFinite(own.gain_loss_pct)?own.gain_loss_pct:null;
 const ownSharing=Boolean(own&&sharingPerformance(own));
 const viewerRanked=ranked.find(row=>isViewerRow(row,viewerId,viewerEmail));
 const state=!setting.enabled?"disabled":average.memberCount===0?"no_sharing_members":!ownSharing?"viewer_not_sharing":"ready";
 return {mode:setting.mode,enabled:setting.enabled,averagePct:average.returnPct,sharingCount:average.memberCount,ownPct,ownSharing,differencePp:ownPct!=null&&average.returnPct!=null?ownPct-average.returnPct:null,rank:viewerRanked?.rank??null,viewerMemberId:viewerRanked?.member_id??null,ranked,state};
}

export type CircleComparisonDiagnostics={
 received:number;sharing:number;
 dropped:{noReturnValue:number;performanceSwitchOff:number;privacyDenied:number;adminComparisonGate:number;duplicateMember:number};
 viewerMatched:boolean;
};

// Value-free admin diagnostic (Batch 6): when comparison is empty even
// though ledger Performance switches are ON, this names the layer dropping
// rows — server sent no return value, switch flag off in the projection,
// explicit privacy denial, admin comparison gate, duplicate member rows, or
// the viewer's own row not matching by id/email/is_viewer. Counts only,
// never values or names.
export function circleComparisonDiagnostics(rows:CircleComparisonRow[],viewerId:string|undefined,viewerEmail?:string):CircleComparisonDiagnostics{
 const dropped={noReturnValue:0,performanceSwitchOff:0,privacyDenied:0,adminComparisonGate:0,duplicateMember:0},seen=new Set<string>();
 let sharing=0;
 for(const row of rows){
  if(seen.has(row.member_id)){dropped.duplicateMember++;continue;}
  seen.add(row.member_id);
  if(row.privacy_authorized===false||row.member_privacy_authorized===false||row.privacy_categories?.performance===false){dropped.privacyDenied++;continue;}
  if(row.show_performance!==true){dropped.performanceSwitchOff++;continue;}
  if(row.gain_loss_pct==null||!Number.isFinite(row.gain_loss_pct)){dropped.noReturnValue++;continue;}
  if(row.admin_comparison_allowed===false){dropped.adminComparisonGate++;continue;}
  sharing++;
 }
 return {received:rows.length,sharing,dropped,viewerMatched:rows.some(row=>isViewerRow(row,viewerId,viewerEmail))};
}

export function circleComparisonDiagnosticsLabel(diagnostics:CircleComparisonDiagnostics,rowsReceivedFromServer?:number){
 // Source named so one screenshot proves which channel fed the card.
 const reasons=[diagnostics.dropped.noReturnValue?`no return value from server ×${diagnostics.dropped.noReturnValue}`:"",diagnostics.dropped.performanceSwitchOff?`performance switch off in projection ×${diagnostics.dropped.performanceSwitchOff}`:"",diagnostics.dropped.privacyDenied?`privacy denial ×${diagnostics.dropped.privacyDenied}`:"",diagnostics.dropped.adminComparisonGate?`admin comparison gate ×${diagnostics.dropped.adminComparisonGate}`:"",diagnostics.dropped.duplicateMember?`duplicate member row ×${diagnostics.dropped.duplicateMember}`:""].filter(Boolean).join(", ");
 const sent=rowsReceivedFromServer!=null&&rowsReceivedFromServer!==diagnostics.received?` (${rowsReceivedFromServer} sent by server)`:"";
 return `Admin check: source getCircleSharedData · ${diagnostics.received} performance row${diagnostics.received===1?"":"s"} received${sent}, ${diagnostics.sharing} sharing${reasons?` · dropped: ${reasons}`:""}${diagnostics.viewerMatched?"":" · your row was not matched by id/email"}`;
}

export function circleComparisonPreferenceKey(userId:string,circleId:string){
 return `coshares.circle.${userId}.${circleId}.comparisonMode`;
}

// Admin-only local fallback, used only until the server confirms the
// admin's mode for the whole Circle. Members never read this key.
export function circleComparisonAdminFallbackKey(circleId:string){
 return `coshares.circle.${circleId}.comparisonModeAdminFallback`;
}

export function circleComparisonRows<T extends CircleComparisonRow>(rows:T[],mode:CircleComparisonMode,viewerId:string|undefined,viewerEmail?:string):T[]{
 if(mode==="group")return rankedComparisonRows(rows);
 return rows.filter(row=>isViewerRow(row,viewerId,viewerEmail)&&row.gain_loss_pct!=null).slice(0,1);
}
