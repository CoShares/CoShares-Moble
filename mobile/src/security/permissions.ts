import { Linking, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import { loadNativeNotifications } from "@/notifications/native";

export type DevicePermission = "notifications" | "photos" | "camera";
export type PermissionState = {
  status: "granted" | "denied" | "undetermined";
  canAskAgain: boolean;
  supported?: boolean;
};

const UNSUPPORTED: PermissionState = {
  status: "undetermined",
  canAskAgain: false,
  supported: false,
};

function state(value: { status: string; canAskAgain?: boolean }): PermissionState {
  return {
    status:
      value.status === "granted"
        ? "granted"
        : value.status === "denied"
          ? "denied"
          : "undetermined",
    canAskAgain: value.canAskAgain !== false,
  };
}

// Batch 10 fix 3: JS updates can reach a dev build compiled before
// expo-image-picker was added. Importing it then throws "Cannot find
// native module 'ExponentImagePicker'" and red-screens Profile &
// Settings on open (Derrick, Dec 21). Check for the native module first
// and report the permission as unsupported instead of importing blind.
export async function loadImagePicker() {
  if (!requireOptionalNativeModule("ExponentImagePicker")) return undefined;
  try {
    return await import("expo-image-picker");
  } catch {
    return undefined;
  }
}

export async function devicePermissionState(
  permission: DevicePermission,
): Promise<PermissionState> {
  try {
    if (permission === "notifications") {
      const Notifications = await loadNativeNotifications();
      return Notifications
        ? { ...state(await Notifications.getPermissionsAsync()), supported: true }
        : UNSUPPORTED;
    }
    const ImagePicker = await loadImagePicker();
    if (!ImagePicker) return UNSUPPORTED;
    if (permission === "photos") {
      return {
        ...state(await ImagePicker.getMediaLibraryPermissionsAsync()),
        supported: true,
      };
    }
    return {
      ...state(await ImagePicker.getCameraPermissionsAsync()),
      supported: true,
    };
  } catch {
    return UNSUPPORTED;
  }
}

export async function requestDevicePermission(
  permission: DevicePermission,
): Promise<PermissionState> {
  const current = await devicePermissionState(permission);
  if (current.supported === false) return current;
  if (current.status === "denied" && !current.canAskAgain) {
    await Linking.openSettings();
    return current;
  }
  try {
    if (permission === "notifications") {
      const Notifications = await loadNativeNotifications();
      return Notifications
        ? {
            ...state(
              await Notifications.requestPermissionsAsync({
                ios: { allowAlert: true, allowBadge: true, allowSound: true },
              }),
            ),
            supported: true,
          }
        : UNSUPPORTED;
    }
    const ImagePicker = await loadImagePicker();
    if (!ImagePicker) return UNSUPPORTED;
    if (permission === "photos") {
      return {
        ...state(await ImagePicker.requestMediaLibraryPermissionsAsync()),
        supported: true,
      };
    }
    return {
      ...state(await ImagePicker.requestCameraPermissionsAsync()),
      supported: true,
    };
  } catch {
    return UNSUPPORTED;
  }
}

export const notificationsSupported = Platform.OS !== "web";
