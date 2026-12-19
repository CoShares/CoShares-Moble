import {Linking,Platform} from "react-native";
import {loadNativeNotifications} from "@/notifications/native";

export type DevicePermission="notifications"|"photos"|"camera";
export type PermissionState={status:"granted"|"denied"|"undetermined";canAskAgain:boolean;supported?:boolean};

function state(value:{status:string;canAskAgain?:boolean}):PermissionState{return {status:value.status==="granted"?"granted":value.status==="denied"?"denied":"undetermined",canAskAgain:value.canAskAgain!==false};}
export async function devicePermissionState(permission:DevicePermission):Promise<PermissionState>{
  if(permission==="notifications"){const Notifications=await loadNativeNotifications();return Notifications?{...state(await Notifications.getPermissionsAsync()),supported:true}:{status:"undetermined",canAskAgain:false,supported:false};}
  const ImagePicker=await import("expo-image-picker");
  if(permission==="photos")return state(await ImagePicker.getMediaLibraryPermissionsAsync());
  return state(await ImagePicker.getCameraPermissionsAsync());
}
export async function requestDevicePermission(permission:DevicePermission):Promise<PermissionState>{
  const current=await devicePermissionState(permission);
  if(current.status==="denied"&&!current.canAskAgain){await Linking.openSettings();return current;}
  if(permission==="notifications"){const Notifications=await loadNativeNotifications();return Notifications?{...state(await Notifications.requestPermissionsAsync({ios:{allowAlert:true,allowBadge:true,allowSound:true}})),supported:true}:{status:"undetermined",canAskAgain:false,supported:false};}
  const ImagePicker=await import("expo-image-picker");
  if(permission==="photos")return state(await ImagePicker.requestMediaLibraryPermissionsAsync());
  return state(await ImagePicker.requestCameraPermissionsAsync());
}
export const notificationsSupported=Platform.OS!=="web";
