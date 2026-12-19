import {router} from "expo-router";
import {useEffect} from "react";
import {restoreSession,subscribeToSession} from "@/services/auth";
import {loadNotificationPreferences} from "./storage";
import {inQuietHours,recordNotification,registerNotificationDevice,safeNotificationRoute} from "./service";
import {loadNativeNotifications} from "./native";

export function NotificationProvider({children}:{children:React.ReactNode}){
 useEffect(()=>{
  let userId:string|undefined,received:{remove:()=>void}|undefined,response:{remove:()=>void}|undefined,disposed=false;
  void loadNativeNotifications().then(Notifications=>{if(!Notifications||disposed)return;
   Notifications.setNotificationHandler({handleNotification:async()=>{const user=await restoreSession().catch(()=>null);if(!user)return {shouldShowBanner:false,shouldShowList:false,shouldPlaySound:false,shouldSetBadge:false};const preferences=await loadNotificationPreferences(user.id),hour=new Date().getHours(),quiet=preferences.quietHours.enabled&&inQuietHours(hour,preferences.quietHours.startHour,preferences.quietHours.endHour);return {shouldShowBanner:preferences.enabled&&!quiet,shouldShowList:preferences.enabled,shouldPlaySound:preferences.enabled&&!quiet,shouldSetBadge:preferences.enabled};}});
   received=Notifications.addNotificationReceivedListener(notification=>{if(userId)void recordNotification(userId,notification);});
   response=Notifications.addNotificationResponseReceivedListener(value=>{if(userId)void recordNotification(userId,value.notification);const route=safeNotificationRoute(value.notification.request.content.data.route);if(route)router.push(route as never);});
  });
  void restoreSession().then(user=>{userId=user?.id;if(user)void registerNotificationDevice(user.id,false);}).catch(()=>{});
  const unsubscribe=subscribeToSession(authenticated=>{if(!authenticated)userId=undefined;else void restoreSession().then(user=>{userId=user?.id;if(user)void registerNotificationDevice(user.id,false);});});
  return()=>{disposed=true;received?.remove();response?.remove();unsubscribe();};
 },[]);
 return children;
}
