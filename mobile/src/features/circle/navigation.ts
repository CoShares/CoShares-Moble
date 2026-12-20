export type CircleArea="home"|"invest"|"coach"|"more";
export type CircleInvestSection="portfolio"|"reports";

export const circleAreas:{key:CircleArea;label:string;glyph:string}[]=[
 {key:"home",label:"Home",glyph:"⌂"},{key:"invest",label:"Invest",glyph:"◇"},{key:"coach",label:"Coach",glyph:"✦"},{key:"more",label:"More",glyph:"•••"},
];
export const circleInvestSections:{key:CircleInvestSection;label:string}[]=[{key:"portfolio",label:"Portfolio Hub"},{key:"reports",label:"Reports"}];
export function circleRoute(environmentId:string,area:CircleArea="home"){const root=`/environment/circle/${encodeURIComponent(environmentId)}`;return area==="home"?root:`${root}/${area}`;}
export function circleQueryKey(userId:string|undefined,environmentId:string,resource:string){return ["v1",userId??"anonymous","circle",environmentId,resource] as const;}
export function circleAccessSource(environmentId:string,bootstrapIds:string[],dashboardIds:string[]){if(bootstrapIds.includes(environmentId))return "bootstrap" as const;if(dashboardIds.includes(environmentId))return "dashboard" as const;return null;}
export function isCircleLeaderRole(role:string|undefined){return /^(admin|co[_\s-]?leader)$/i.test((role??"").trim());}
export function isPremiumCircleTier(tier:string|undefined){return /^premium$/i.test((tier??"").trim());}
export function hasCircleReportingAccess(role:string|undefined,tier:string|undefined){return isCircleLeaderRole(role)&&isPremiumCircleTier(tier);}
export const isCircleCoachEligible=hasCircleReportingAccess;

// Cross-invalidation after Circle writes (Batch 6): a privacy or comparison
// change must refresh every surface that renders it — privacy record, shared
// projection, reports/AI context, overview (comparison setting), and the
// dashboard/bootstrap counts — instead of leaving a 24h-stale copy behind.
export function circleInvalidationKeys(userId:string|undefined,environmentId:string,kind:"privacy"|"comparison"|"membership"){
 const circle=(resource:string)=>circleQueryKey(userId,environmentId,resource);
 const shared=[["v1",userId??"anonymous","dashboard"],["v1",userId??"anonymous","bootstrap"]] as const;
 if(kind==="privacy")return [circle("privacy"),circle("shared-portfolio"),circle("reports"),circle("ai"),circle("overview"),...shared];
 if(kind==="comparison")return [circle("overview"),circle("shared-portfolio"),...shared];
 return [circle("overview"),circle("members"),circle("settings"),circle("shared-portfolio"),...shared];
}
