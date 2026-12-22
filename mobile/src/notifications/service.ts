import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import type * as NotificationTypes from "expo-notifications";
import {Platform} from "react-native";
import {nudgeApi} from "./nudge-api";
import {routeFromPushData} from "./nudge";
import {loadNotificationDevice,loadNotificationHistory,loadSeenEvents,saveNotificationDevice,saveNotificationHistory,saveSeenEvents,type NotificationDevice,type NotificationHistoryItem} from "./storage";
export {inQuietHours,safeNotificationRoute} from "./logic";
import {loadNativeNotifications} from "./native";

// Batch 11: registration goes to the Nudge Ledger via nudgeInbox device_register,
// authenticated by the member session. The placeholder service URL is gone.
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
  if(base.expoPushToken&&(Platform.OS==="ios"||Platform.OS==="android")){
   await nudgeApi.registerDevice({expoPushToken:base.expoPushToken,platform:Platform.OS,deviceId:base.installationId,appVersion:Constants.expoConfig?.version,permissionStatus:permission.status});
   base.serviceStatus="registered";base.lastRegisteredAt=new Date().toISOString();
  }
  // No Expo token (simulator/missing project id) stays honest: permission
  // ready, registration not_configured. Inbox and badges still work.
 }catch{base.serviceStatus="error";}
 await saveNotificationDevice(userId,base);return base;
}

export async function unregisterNotificationDevice(userId:string){
 const device=await loadNotificationDevice(userId);
 if(device){try{await nudgeApi.unregisterDevice(device.installationId,device.expoPushToken);}catch{/* Best effort: the ledger also revokes tokens Expo reports dead. */}}
 if(device)await saveNotificationDevice(userId,{...device,serviceStatus:"disabled"});
}

export async function recordNotification(userId:string,notification:NotificationTypes.Notification):Promise<NotificationHistoryItem|undefined>{
 const data=notification.request.content.data,eventId=typeof data.nudge_id==="string"?data.nudge_id:typeof data.eventId==="string"?data.eventId:notification.request.identifier;
 const seen=await loadSeenEvents(userId);if(seen.includes(eventId))return undefined;
 const item:NotificationHistoryItem={id:notification.request.identifier,eventId,title:notification.request.content.title||"CoShares update",body:notification.request.content.body||"Open CoShares to review this update.",route:routeFromPushData(data),receivedAt:new Date().toISOString()};
 const history=await loadNotificationHistory(userId);await Promise.all([saveSeenEvents(userId,[eventId,...seen]),saveNotificationHistory(userId,[item,...history])]);return item;
}
