import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import type * as NotificationTypes from "expo-notifications";
import {Platform} from "react-native";
import {loadAccessToken} from "@/adapters/base44/auth";
import {publicHttpsUrl} from "@/services/config";
import {loadNotificationDevice,loadNotificationHistory,loadNotificationPreferences,loadSeenEvents,saveNotificationDevice,saveNotificationHistory,saveSeenEvents,type NotificationDevice,type NotificationHistoryItem} from "./storage";
export {inQuietHours,safeNotificationRoute} from "./logic";
import {safeNotificationRoute} from "./logic";
import {loadNativeNotifications} from "./native";

export function notificationServiceUrl(){return publicHttpsUrl(Constants.expoConfig?.extra?.notificationsServiceUrl);}
async function installationId(userId:string){const current=await loadNotificationDevice(userId);return current?.installationId??Crypto.randomUUID();}
export async function registerNotificationDevice(userId:string,requestPermission=false):Promise<NotificationDevice>{
 const Notifications=await loadNativeNotifications();
 if(!Notifications){const unavailable:NotificationDevice={installationId:await installationId(userId),platform:Platform.OS,permission:"unavailable",serviceStatus:"disabled"};await saveNotificationDevice(userId,unavailable);return unavailable;}
 let permission=await Notifications.getPermissionsAsync();
 if(requestPermission&&permission.status!=="granted"&&permission.canAskAgain)permission=await Notifications.requestPermissionsAsync({ios:{allowAlert:true,allowBadge:true,allowSound:true}});
 const base:NotificationDevice={installationId:await installationId(userId),platform:Platform.OS,permission:permission.status,serviceStatus:permission.status==="granted"?"not_configured":"disabled"};
 if(permission.status!=="granted"){await saveNotificationDevice(userId,base);return base;}
 try{
  if(Constants.isDevice){
   const native=await Notifications.getDevicePushTokenAsync();base.nativeToken=String(native.data);base.nativeTokenType=native.type;
   const projectId=Constants.expoConfig?.extra?.eas?.projectId;if(projectId)base.expoPushToken=(await Notifications.getExpoPushTokenAsync({projectId})).data;
  }
  const url=notificationServiceUrl();
  if(url){
   const token=await loadAccessToken();if(!token)throw new Error("A valid CoShares session is required.");
   const preferences=await loadNotificationPreferences(userId);
   const response=await fetch(`${url}/v1/devices`,{method:"PUT",headers:{authorization:`Bearer ${token}`,"content-type":"application/json"},body:JSON.stringify({...base,preferences,appVersion:Constants.expoConfig?.version})});
   if(!response.ok)throw new Error(`Notification registration failed (${response.status}).`);
   base.serviceStatus="registered";base.lastRegisteredAt=new Date().toISOString();
  }
 }catch{base.serviceStatus=notificationServiceUrl()?"error":"not_configured";}
 await saveNotificationDevice(userId,base);return base;
}

export async function unregisterNotificationDevice(userId:string){
 const device=await loadNotificationDevice(userId),url=notificationServiceUrl();
 if(url&&device){try{const token=await loadAccessToken();if(token)await fetch(`${url}/v1/devices/${encodeURIComponent(device.installationId)}`,{method:"DELETE",headers:{authorization:`Bearer ${token}`}});}catch{/* Best effort: the service must also expire invalid tokens. */}}
 if(device)await saveNotificationDevice(userId,{...device,serviceStatus:"disabled"});
}

export async function recordNotification(userId:string,notification:NotificationTypes.Notification):Promise<NotificationHistoryItem|undefined>{
 const data=notification.request.content.data,eventId=typeof data.eventId==="string"?data.eventId:notification.request.identifier;
 const seen=await loadSeenEvents(userId);if(seen.includes(eventId))return undefined;
 const item:NotificationHistoryItem={id:notification.request.identifier,eventId,title:notification.request.content.title||"CoShares update",body:notification.request.content.body||"Open CoShares to review this update.",route:safeNotificationRoute(data.route),receivedAt:new Date().toISOString()};
 const history=await loadNotificationHistory(userId);await Promise.all([saveSeenEvents(userId,[eventId,...seen]),saveNotificationHistory(userId,[item,...history])]);return item;
}
