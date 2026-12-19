import type {SocialContentItem} from "../../models";

export type SocialTab="all"|"briefs"|"shifts"|"coshares"|"playbook"|"conversation"|"saved";
export const socialTabs:{id:SocialTab;label:string}[]=[{id:"all",label:"All"},{id:"briefs",label:"Briefs"},{id:"shifts",label:"Shifts"},{id:"coshares",label:"CoShares"},{id:"playbook",label:"Playbook"},{id:"conversation",label:"Conversation"},{id:"saved",label:"Saved"}];
// Current five streams. Retired series keys stay in the record so older
// items still render, but they carry a generic label and are not filterable.
export const currentContentTypes:SocialContentItem["contentType"][]=["market_brief","wealth_shift","inside_coshares","ownership_playbook","community_conversation"];
export const contentLabels:Record<SocialContentItem["contentType"],string>={market_brief:"Daily Market Brief",wealth_shift:"The Wealth Shift",inside_coshares:"Inside CoShares",ownership_playbook:"The Ownership Playbook",community_conversation:"The Community Conversation",company_spotlight:"CoShares",investing_education:"CoShares",etf_spotlight:"CoShares",weekly_recap:"CoShares",weekend_learning:"CoShares",community_poll:"CoShares"};
// Tab mapping (Derrick, Dec 18, 2026): Briefs=Daily Market Brief, Shifts=The Wealth Shift, CoShares=Inside CoShares, Playbook=The Ownership Playbook, Conversation=The Community Conversation.
export const tabContentTypes:Partial<Record<SocialTab,SocialContentItem["contentType"]>>={briefs:"market_brief",shifts:"wealth_shift",coshares:"inside_coshares",playbook:"ownership_playbook",conversation:"community_conversation"};
export type SocialFilters={search:string;types:Set<SocialContentItem["contentType"]>;dateFrom:string;dateTo:string};
export function filterSocialContent(items:SocialContentItem[],tab:SocialTab,savedIds:Set<string>,filters:SocialFilters){
 const query=filters.search.trim().toLowerCase();
 const from=filters.dateFrom?new Date(`${filters.dateFrom}T00:00:00`).getTime():null;
 const to=filters.dateTo?new Date(`${filters.dateTo}T23:59:59.999`).getTime():null;
 return items.filter(item=>{
  if(tab==="saved"&&!savedIds.has(item.id))return false;
  if(!filters.types.size){const tabType=tabContentTypes[tab];if(tabType&&item.contentType!==tabType)return false;}
  if(filters.types.size&&!filters.types.has(item.contentType))return false;
  if(query&&!`${item.title} ${item.feedPreview}`.toLowerCase().includes(query))return false;
  const date=new Date(item.publishedAt).getTime();
  return !(from!==null&&date<from)&&!(to!==null&&date>to);
 });
}
export function formatSocialDate(value:string){const date=new Date(value);return Number.isNaN(date.getTime())?"Recently":date.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});}
export function socialShareUrl(id:string,base="https://www.co-shares.com"){return `${base.replace(/\/$/,"")}/article/${encodeURIComponent(id)}`;}
export function emptySocialMessage(tab:SocialTab,filtered:boolean){if(filtered)return "No stories match these filters.";if(tab==="saved")return "Save articles to build your personal reading list.";return "New stories will appear here as they are published.";}
