import Constants from "expo-constants";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import {publicHttpsUrl} from "../../services/config";
import type {HostedFlowResult} from "../../services/ports";

export function canonicalHostedOrigin(value:string){const origin=new URL(value).origin;return new URL(origin).hostname==="coshares.base44.app"?"https://www.co-shares.com":origin;}
function hostedAppBaseUrl(){
 const extra=Constants.expoConfig?.extra??{};
 const configured=publicHttpsUrl(extra.base44AppBaseUrl);
 if(configured)return canonicalHostedOrigin(configured);
 const login=publicHttpsUrl(extra.hostedLoginUrl);
 if(!login)throw new Error("Secure CoShares web access is not configured.");
 return canonicalHostedOrigin(login);
}
// Provider authorization links are issued by the authenticated Base44 backend
// and normally contain signed query parameters. They are not static app config,
// so do not run them through publicHttpsUrl (which intentionally rejects query
// strings). Still reject unsafe schemes, embedded credentials, and fragments.
function serverIssuedHttpsRedirect(value:unknown){
 if(typeof value!=="string"||!value.trim())throw new Error("The brokerage connection link is unavailable.");
 let parsed:URL;
 try{parsed=new URL(value.trim());}catch{throw new Error("The brokerage connection link is unavailable.");}
 if(parsed.protocol!=="https:"||parsed.username||parsed.password||parsed.hash)throw new Error("The brokerage connection link is invalid.");
 return parsed.toString();
}
function soloBrokerageUrl(soloProfileId:string){
 const id=soloProfileId.trim();
 if(!id||id.length>160||!/^[A-Za-z0-9_-]+$/.test(id))throw new Error("The Solo portfolio reference is invalid.");
 return `${hostedAppBaseUrl()}/solo/${encodeURIComponent(id)}/settings/accounts`;
}
function soloBillingUrl(soloProfileId:string){
 const id=soloProfileId.trim();
 if(!id||id.length>160||!/^[A-Za-z0-9_-]+$/.test(id))throw new Error("The Solo portfolio reference is invalid.");
 return `${hostedAppBaseUrl()}/solo/${encodeURIComponent(id)}/settings/payments`;
}
function circleSettingsUrl(circleId:string,section:"personal"|"members"|"admin"|"payments"){
 const id=circleId.trim();
 if(!id||id.length>160||!/^[A-Za-z0-9_-]+$/.test(id))throw new Error("The Circle reference is invalid.");
 const routes={personal:"settings/personal",members:"circle/members",admin:"settings/admin",payments:"settings/payments"} as const;
 return `${hostedAppBaseUrl()}/circles/${encodeURIComponent(id)}/${routes[section]}`;
}
export async function openSoloBrokerage(soloProfileId:string):Promise<HostedFlowResult>{
 const result=await WebBrowser.openBrowserAsync(soloBrokerageUrl(soloProfileId),{presentationStyle:WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,showTitle:true,enableBarCollapsing:false});
 return {status:result.type==="cancel"?"cancelled":"returned"};
}
export async function openBrokerageRedirect(value:string):Promise<HostedFlowResult>{
 const url=serverIssuedHttpsRedirect(value);
 const callbackUrl=Linking.createURL("flow/callback");
 const result=await WebBrowser.openAuthSessionAsync(url,callbackUrl);
 if(result.type==="success"){
  const returned=new URL(result.url);
  if(returned.searchParams.get("status")==="error"){
   const messages:Record<string,string>={auth_required:"Please sign in again before connecting a brokerage.",provider_error:"The brokerage provider could not complete the connection. Please retry.",callback_failed:"CoShares could not save the brokerage connection. Please retry.",invalid_target:"The secure return link is invalid. Please restart the connection from Accounts."};
   throw new Error(messages[returned.searchParams.get("code")||""]||"CoShares could not complete the brokerage connection. Please retry.");
  }
 }
 return {status:result.type==="success"?"returned":"cancelled"};
}
export async function openSoloBilling(soloProfileId:string):Promise<HostedFlowResult>{
 const result=await WebBrowser.openBrowserAsync(soloBillingUrl(soloProfileId),{presentationStyle:WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,showTitle:true,enableBarCollapsing:false});
 return {status:result.type==="cancel"?"cancelled":"returned"};
}
export async function openCircleSettings(circleId:string,section:"personal"|"members"|"admin"|"payments"):Promise<HostedFlowResult>{
 const result=await WebBrowser.openBrowserAsync(circleSettingsUrl(circleId,section),{presentationStyle:WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,showTitle:true,enableBarCollapsing:false});
 return {status:result.type==="cancel"?"cancelled":"returned"};
}
export async function openContributionCheckout(value:string):Promise<HostedFlowResult>{
 const url=serverIssuedHttpsRedirect(value);
 const result=await WebBrowser.openBrowserAsync(url,{presentationStyle:WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,showTitle:true,enableBarCollapsing:false});
 return {status:result.type==="cancel"?"cancelled":"returned"};
}
export const brokerageFlowUrlForTesting=soloBrokerageUrl;
export const serverIssuedBrokerageUrlForTesting=serverIssuedHttpsRedirect;
export const circleSettingsUrlForTesting=circleSettingsUrl;
