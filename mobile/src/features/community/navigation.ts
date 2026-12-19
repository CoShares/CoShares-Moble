export type CommunityArea="home"|"network"|"coach"|"more";
export const communityAreas:{key:CommunityArea;label:string;glyph:string}[]=[
 {key:"home",label:"Home",glyph:"⌂"},{key:"network",label:"Network",glyph:"◎"},{key:"coach",label:"AI Coach",glyph:"✦"},{key:"more",label:"More",glyph:"•••"},
];
export const COMMUNITY_PLAN={monthlyPrice:99,memberAllowance:125} as const;
export const COMMUNITY_PREVIEW={id:"test-community-preview",displayName:"TEST",role:"Platform Admin",detail:"Mobile framework preview"} as const;
export function isCommunityPreview(environmentId:string){return environmentId===COMMUNITY_PREVIEW.id;}
export function communityRoute(environmentId:string,area:CommunityArea="home"){const root=`/environment/community/${encodeURIComponent(environmentId)}`;return area==="home"?root:`${root}/${area}`;}
export function communityQueryKey(userId:string|undefined,environmentId:string,resource:string){return ["v1",userId??"anonymous","community",environmentId,resource] as const;}
