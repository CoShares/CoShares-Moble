import Constants from "expo-constants";
import "../../polyfills/crypto";
import "../../polyfills/event-target";
import {resolveBase44AppId} from "../../config/base44";
import {publicHttpsUrl} from "../../services/config";
export function base44Configuration(){
 const extra=Constants.expoConfig?.extra??{};
 return {appId:resolveBase44AppId(typeof extra.base44AppId==="string"?extra.base44AppId:undefined),serverUrl:publicHttpsUrl(extra.apiBaseUrl??extra.base44ApiUrl),appBaseUrl:publicHttpsUrl(extra.base44AppBaseUrl)};
}
export async function createBase44Client(token?:string){
 const {createClient}=await import("@base44/sdk");
 // Native owns session verification. Enabling the SDK's browser-oriented
 // requiresAuth check starts an extra auth request for every short-lived client
 // and attempts browser redirects that do not exist in React Native.
 return createClient({...base44Configuration(),token,requiresAuth:false});
}
