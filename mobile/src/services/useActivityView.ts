import { useEffect } from "react";
import {
  recordActivityView,
  type ActivityEventInput,
} from "./activity";

/**
 * Record an environment/feature view when a screen mounts. Repeat views
 * of the same environment inside the throttle window are dropped by the
 * activity service, so tabbing back and forth does not spam the ledger.
 */
export function useActivityView(input: ActivityEventInput | null): void {
  const key = input
    ? `${input.action}:${input.environmentType ?? ""}:${
        input.environmentId ?? ""
      }:${input.referenceId ?? ""}`
    : "";
  useEffect(() => {
    if (input) recordActivityView(input);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
