import { AppState, Platform } from "react-native";
import Constants from "expo-constants";
import {
  ACTIVITY_FLUSH_INTERVAL_MS,
  configureActivity,
  flushActivity,
} from "./activity";

let trackingStarted = false;

/**
 * Register platform facts and start interval + background flushing.
 * Called once from the root layout; safe to call more than once.
 */
export function startActivityTracking(): void {
  configureActivity({
    platform: Platform.OS,
    version: Constants.expoConfig?.version,
  });
  if (trackingStarted) return;
  trackingStarted = true;
  void flushActivity();
  setInterval(() => void flushActivity(), ACTIVITY_FLUSH_INTERVAL_MS);
  AppState.addEventListener("change", (state) => {
    if (state === "background" || state === "inactive") {
      void flushActivity();
    }
  });
}
