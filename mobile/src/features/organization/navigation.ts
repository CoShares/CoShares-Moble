export type OrganizationArea="home"|"network"|"coach"|"more";
export const organizationAreas:{key:OrganizationArea;label:string;glyph:string}[]=[{key:"home",label:"Home",glyph:"⌂"},{key:"network",label:"Network",glyph:"◎"},{key:"coach",label:"AI Coach",glyph:"✦"},{key:"more",label:"More",glyph:"•••"}];
export const ORGANIZATION_PLAN={monthlyPrice:179,memberAllowance:250} as const;
export const ORGANIZATION_PREVIEW={id:"test-organization-preview",displayName:"TEST",role:"Platform Admin",detail:"Mobile framework preview"} as const;
export function isOrganizationPreview(environmentId:string){return environmentId===ORGANIZATION_PREVIEW.id;}
export function organizationRoute(environmentId:string,area:OrganizationArea="home"){const root=`/environment/organization/${encodeURIComponent(environmentId)}`;return area==="home"?root:`${root}/${area}`;}
export function organizationQueryKey(userId:string|undefined,environmentId:string,resource:string){return ["v1",userId??"anonymous","organization",environmentId,resource] as const;}
