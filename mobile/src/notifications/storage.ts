import {privateStorage} from "@/services/auth";
import {NOTIFICATION_PREFERENCES,type NotificationPreferenceKey} from "./catalog";

export type QuietHours={enabled:boolean;startHour:number;endHour:number};
export type NotificationPreferences={version:1;enabled:boolean;values:Record<NotificationPreferenceKey,boolean>;quietHours:QuietHours};
export type NotificationHistoryItem={id:string;eventId:string;title:string;body:string;route?:string;receivedAt:string;readAt?:string};
export type NotificationDevice={installationId:string;platform:string;nativeToken?:string;nativeTokenType?:string;expoPushToken?:string;permission:string;serviceStatus:"not_configured"|"registered"|"error"|"disabled";lastRegisteredAt?:string};
const key=(userId:string,suffix:string)=>`coshares.notifications.${userId}.${suffix}`;
export function defaultNotificationPreferences():NotificationPreferences{return {version:1,enabled:true,values:Object.fromEntries(NOTIFICATION_PREFERENCES.map(item=>[item.key,item.defaultEnabled])) as Record<NotificationPreferenceKey,boolean>,quietHours:{enabled:false,startHour:22,endHour:7}};}
function parse<T>(value:string|null,fallback:T):T{if(!value)return fallback;try{return {...fallback,...JSON.parse(value)};}catch{return fallback;}}
export async function loadNotificationPreferences(userId:string){const fallback=defaultNotificationPreferences(),stored=parse(await privateStorage.get(key(userId,"preferences")),fallback);return {...fallback,...stored,values:{...fallback.values,...stored.values},quietHours:{...fallback.quietHours,...stored.quietHours}};}
export async function saveNotificationPreferences(userId:string,value:NotificationPreferences){await privateStorage.set(key(userId,"preferences"),JSON.stringify(value));}
export async function loadNotificationHistory(userId:string){return parse<NotificationHistoryItem[]>(await privateStorage.get(key(userId,"history")),[]);}
export async function saveNotificationHistory(userId:string,value:NotificationHistoryItem[]){await privateStorage.set(key(userId,"history"),JSON.stringify(value.slice(0,100)));}
export async function loadNotificationDevice(userId:string){return parse<NotificationDevice|null>(await privateStorage.get(key(userId,"device")),null);}
export async function saveNotificationDevice(userId:string,value:NotificationDevice){await privateStorage.set(key(userId,"device"),JSON.stringify(value));}
export async function loadSeenEvents(userId:string){return parse<string[]>(await privateStorage.get(key(userId,"seen")),[]);}
export async function saveSeenEvents(userId:string,value:string[]){await privateStorage.set(key(userId,"seen"),JSON.stringify(value.slice(0,250)));}
