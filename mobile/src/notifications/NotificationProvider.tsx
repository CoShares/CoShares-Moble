import {router} from "expo-router";
import {useEffect} from "react";
import {AppState,Platform} from "react-native";
import {restoreSession,subscribeToSession} from "@/services/auth";
import {loadNotificationPreferences} from "./storage";
import {inQuietHours,recordNotification,registerNotificationDevice} from "./service";
import {loadNativeNotifications} from "./native";
import {nudgeApi} from "./nudge-api";
import {routeFromPushData,totalBadgeCount} from "./nudge";

// Push is a delivery channel; the Nudge Ledger is the record. This
// provider registers the device, keeps the app badge equal to the
// ledger's unseen count, and routes taps through the ledger handler.
export function NotificationProvider({children}:{children:React.ReactNode}){
 useEffect(()=>{
  let userId:string|undefined,lastRegisterAt=0,received:{remove:()=>void}|undefined,response:{remove:()=>void}|undefined,tokenSub:{remove:()=>void}|undefined,disposed=false;
  const syncBadge=async()=>{if(!userId)return;try{const badge=await nudgeApi.badge();const Notifications=await loadNativeNotifications();await Notifications?.setBadgeCountAsync(totalBadgeCount(badge));}catch{/* Badge sync is best-effort; inbox remains truth. */}};
  void loadNativeNotifications().then(async Notifications=>{if(!Notifications||disposed)return;
   if(Platform.OS==="android"){
    // Server sends channelId "nudges"; the channel must exist on device.
    await Notifications.setNotificationChannelAsync("nudges",{name:"CoShares nudges",importance:Notifications.AndroidImportance.HIGH}).catch(()=>undefined);
    await Notifications.setNotificationChannelAsync("coshares-updates",{name:"CoShares updates",importance:Notifications.AndroidImportance.DEFAULT}).catch(()=>undefined);
   }
   Notifications.setNotificationHandler({handleNotification:async()=>{const user=await restoreSession().catch(()=>null);if(!user)return {shouldShowBanner:false,shouldShowList:false,shouldPlaySound:false,shouldSetBadge:false};const preferences=await loadNotificationPreferences(user.id),hour=new Date().getHours(),quiet=preferences.quietHours.enabled&&inQuietHours(hour,preferences.quietHours.startHour,preferences.quietHours.endHour);return {shouldShowBanner:preferences.enabled&&!quiet,shouldShowList:preferences.enabled,shouldPlaySound:preferences.enabled&&!quiet,shouldSetBadge:preferences.enabled};}});
   received=Notifications.addNotificationReceivedListener(notification=>{if(userId)void recordNotification(userId,notification);void syncBadge();});
   response=Notifications.addNotificationResponseReceivedListener(value=>{if(userId)void recordNotification(userId,value.notification);const route=routeFromPushData(value.notification.request.content.data);router.push(route as never);void syncBadge();});
   tokenSub=Notifications.addPushTokenListener(()=>{if(userId)void registerNotificationDevice(userId,false);});
   // Cold start from a push tap: handle the response that launched us.
   const last=await Notifications.getLastNotificationResponseAsync().catch(()=>null);
   if(last&&!disposed){const route=routeFromPushData(last.notification.request.content.data);if(route.startsWith("/nudges/"))router.push(route as never);}
  });
  const activate=(id:string)=>{userId=id;lastRegisterAt=Date.now();void registerNotificationDevice(id,false);void syncBadge();};
  void restoreSession().then(user=>{if(user)activate(user.id);}).catch(()=>{});
  const unsubscribe=subscribeToSession(authenticated=>{if(!authenticated){userId=undefined;void loadNativeNotifications().then(N=>N?.setBadgeCountAsync(0)).catch(()=>undefined);}else void restoreSession().then(user=>{if(user)activate(user.id);});});
  let previousPhase=AppState.currentState;const appState=AppState.addEventListener("change",state=>{const returned=state==="active"&&previousPhase==="background";previousPhase=state;if(returned&&userId){void syncBadge();
   // Re-register at most every 15 minutes on foreground; token rotation
   // and sign-in register immediately through their own listeners.
   if(Date.now()-lastRegisterAt>15*60_000){lastRegisterAt=Date.now();void registerNotificationDevice(userId,false);}}});
  return()=>{disposed=true;received?.remove();response?.remove();tokenSub?.remove();unsubscribe();appState.remove();};
 },[]);
 return children;
}
