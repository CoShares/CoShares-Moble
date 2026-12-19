import {requireOptionalNativeModule} from "expo-modules-core";

// JS updates can reach an older development client before a new native build is
// installed. Never import expo-notifications until its native module exists.
export function nativeNotificationsAvailable(){const module=requireOptionalNativeModule<{getDevicePushTokenAsync?:unknown}>("ExpoPushTokenManager");return typeof module?.getDevicePushTokenAsync==="function";}
export async function loadNativeNotifications(){if(!nativeNotificationsAvailable())return undefined;return import("expo-notifications");}
