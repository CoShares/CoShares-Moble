// Batch 19 sheet rules, kept pure so the gesture/keyboard decisions are
// unit-testable without a device. The grab bar is a real control now:
// drag follows the finger downward only, release past the distance or
// velocity threshold dismisses, anything else springs back.

export const SHEET_DISMISS_DISTANCE = 90;
export const SHEET_DISMISS_VELOCITY = 0.8; // px per ms, downward

/** Downward-only drag offset; upward drags never lift the sheet. */
export function clampSheetDrag(dy: number): number {
  return Math.max(0, dy);
}

export function shouldDismissSheet(
  dy: number,
  velocityY: number,
  dismissible = true,
): boolean {
  if (!dismissible) return false;
  if (dy >= SHEET_DISMISS_DISTANCE) return true;
  // A fast downward flick dismisses from a shorter drag, but a flick
  // starting upward (negative dy) never does.
  return dy > 24 && velocityY >= SHEET_DISMISS_VELOCITY;
}

/** Backdrop tap / Android back / accessibility tap share one rule. */
export function sheetDismissAllowed(dismissible = true): boolean {
  return dismissible;
}
