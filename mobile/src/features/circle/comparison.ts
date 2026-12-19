export type CircleComparisonMode="benchmark"|"group";

export type CircleComparisonRow={
 member_id:string;
 member_name:string;
 gain_loss_pct:number|null;
 show_performance:boolean;
 is_viewer?:boolean;
 admin_comparison_allowed?:boolean;
 member_privacy_authorized?:boolean;
 privacy_authorized?:boolean;
 privacy_categories?:{performance:boolean};
};

export function circleComparisonMode(value:unknown):CircleComparisonMode{
 return typeof value==="string"&&value.trim().toLowerCase()==="group"?"group":"benchmark";
}

export function performanceAuthorized(row:CircleComparisonRow){
 if(row.gain_loss_pct==null||!Number.isFinite(row.gain_loss_pct))return false;
 // The shared-portfolio response is already the server's authorized
 // projection. New ledger responses carry the explicit six-category flags;
 // older authorized projections carry only show_performance. Honor explicit
 // denials, but do not discard a server-returned authorized percentage merely
 // because a newly added metadata field is absent.
 if(row.is_viewer===true)return true;
 return row.privacy_authorized!==false&&row.member_privacy_authorized!==false&&row.privacy_categories?.performance!==false&&row.show_performance===true;
}

export function groupComparisonAuthorized(row:CircleComparisonRow){
 return row.admin_comparison_allowed!==false&&performanceAuthorized(row);
}

export function circleAverageReturn(rows:CircleComparisonRow[]){
 const authorized=rows.filter(performanceAuthorized).map(row=>row.gain_loss_pct as number);
 return {returnPct:authorized.length?authorized.reduce((sum,value)=>sum+value,0)/authorized.length:null,memberCount:authorized.length};
}

export function circleComparisonPreferenceKey(userId:string,circleId:string){
 return `coshares.circle.${userId}.${circleId}.comparisonMode`;
}

export function circleComparisonRows<T extends CircleComparisonRow>(rows:T[],mode:CircleComparisonMode,viewerId:string|undefined):T[]{
 if(mode==="group")return rows.filter(groupComparisonAuthorized);
 return rows.filter(row=>(row.is_viewer===true||Boolean(viewerId&&row.member_id===viewerId))&&row.gain_loss_pct!=null).slice(0,1);
}
