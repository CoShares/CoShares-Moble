import { type ReactNode, useEffect, useRef } from "react";
import {
  Animated,
  InputAccessoryView,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, spacing } from "@/theme/tokens";
import {
  clampSheetDrag,
  sheetDismissAllowed,
  shouldDismissSheet,
} from "./sheet-logic";

/**
 * Batch 19 — one shared sheet for every modal in the app, RN core only
 * (no bottom-sheet library, no native rebuild; PhotoViewer already proved
 * raw responders work here).
 *
 * Keyboard same plane: the KeyboardAvoidingView lives INSIDE the Modal.
 * A KAV outside an RN Modal cannot lift modal content — that was the
 * contribution/Refine trap where the keypad covered the amount, the
 * dates, and the Save/Show-articles buttons. Here the sheet is anchored
 * to the bottom of the KAV, so sheet + input + footer ride up with the
 * keyboard together, and tall sheets shrink (maxHeight) instead of
 * pushing the focused input off-screen.
 *
 * Dismissal, all through one rule (`dismissible`): swipe down on the
 * grab-bar header zone (never the scroll body, so lists keep scrolling),
 * backdrop tap, Android back (onRequestClose), and an accessibility tap
 * on the handle. Busy/payment sheets pass dismissible={false} and every
 * path springs back / no-ops together.
 */
export const KEYBOARD_DONE_ACCESSORY_ID = "coshares-keyboard-done";

/** Spread onto decimal-pad / number-pad / date inputs: iOS pads have no
 * return key, so the Done bar is the only escape. No-op on Android,
 * whose pads carry their own confirm key. */
export const keyboardDoneProps =
  Platform.OS === "ios"
    ? ({ inputAccessoryViewID: KEYBOARD_DONE_ACCESSORY_ID } as const)
    : ({} as const);

/** The Done bar itself. CoSharesSheet renders it; screens with pad inputs
 * outside a sheet render it once themselves. */
export function KeyboardDoneAccessory() {
  if (Platform.OS !== "ios") return null;
  return (
    <InputAccessoryView nativeID={KEYBOARD_DONE_ACCESSORY_ID}>
      <View style={s.accessory}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Done, hide keyboard"
          onPress={() => Keyboard.dismiss()}
          style={({ pressed }) => [s.accessoryButton, pressed && s.pressed]}
        >
          <Text style={s.accessoryText}>Done</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

export type CoSharesSheetProps = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Pinned below the body, above the keyboard (Cancel / Save / Show). */
  footer?: ReactNode;
  /** False while busy/paying: swipe, backdrop, and back all hold. */
  dismissible?: boolean;
  /** Android back override (PhotoViewer: image drag owns dismissal,
   * but back must still close). Defaults to `dismissible`. */
  backDismissible?: boolean;
  animationType?: "slide" | "fade" | "none";
  safeBottom?: boolean;
  /** Fixed height for tall sheets (directory, pickers, report pages). */
  height?: ViewStyle["height"];
  maxHeight?: ViewStyle["maxHeight"];
  /** Wrap the body in a scroll view (sheets without their own). */
  scrollable?: boolean;
  showHandle?: boolean;
  accessibilityLabel?: string;
  onShow?: () => void;
  sheetStyle?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
};

export function CoSharesSheet({
  visible,
  onClose,
  children,
  footer,
  dismissible = true,
  backDismissible,
  animationType = "slide",
  safeBottom = true,
  height,
  maxHeight = "92%",
  scrollable = false,
  showHandle = true,
  accessibilityLabel,
  onShow,
  sheetStyle,
  contentStyle,
}: CoSharesSheetProps) {
  const dragY = useRef(new Animated.Value(0)).current;
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (visible) dragY.setValue(0);
  }, [visible, dragY]);

  const close = () => {
    if (!sheetDismissAllowed(dismissibleRef.current)) return;
    Keyboard.dismiss();
    onCloseRef.current();
  };
  const closeFromBack = () => {
    if (!sheetDismissAllowed(backDismissible ?? dismissibleRef.current)) return;
    Keyboard.dismiss();
    onCloseRef.current();
  };

  const pan = useRef(
    PanResponder.create({
      // Header zone only. The body keeps its own scrolling untouched.
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_event, gesture) =>
        Math.abs(gesture.dy) > 4 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderMove: (_event, gesture) => {
        dragY.setValue(clampSheetDrag(gesture.dy));
      },
      onPanResponderRelease: (_event, gesture) => {
        if (shouldDismissSheet(gesture.dy, gesture.vy, dismissibleRef.current)) {
          Keyboard.dismiss();
          Animated.timing(dragY, {
            toValue: 640,
            duration: 180,
            useNativeDriver: true,
          }).start(() => onCloseRef.current());
        } else {
          Animated.spring(dragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start();
      },
    }),
  ).current;

  const body = scrollable ? (
    <ScrollView
      style={s.bodyScroll}
      contentContainerStyle={contentStyle}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[s.body, contentStyle]}>{children}</View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType={animationType}
      onRequestClose={closeFromBack}
      onShow={onShow}
      statusBarTranslucent
      accessibilityViewIsModal
    >
      <KeyboardAvoidingView
        style={s.avoider}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={s.backdrop}
          onPress={close}
        />
        <Animated.View
          style={[
            s.sheet,
            height ? { height } : null,
            { maxHeight, transform: [{ translateY: dragY }] },
            sheetStyle,
          ]}
        >
          <SafeAreaView edges={safeBottom ? ["bottom"] : []} style={[s.safe, height ? s.safeFixed : null]}>
            {showHandle ? (
              <View
                {...pan.panHandlers}
                accessible
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel ?? "Close sheet"}
                accessibilityHint="Swipe down or double tap to close"
                onAccessibilityTap={close}
                style={s.handleZone}
              >
                <View style={s.handle} />
              </View>
            ) : null}
            {body}
            {footer ? <View style={s.footer}>{footer}</View> : null}
          </SafeAreaView>
        </Animated.View>
      </KeyboardAvoidingView>
      <KeyboardDoneAccessory />
    </Modal>
  );
}

const s = StyleSheet.create({
  avoider: { flex: 1, justifyContent: "flex-end" },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(16,37,21,0.38)",
  },
  sheet: {
    backgroundColor: colors.cream,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: spacing.lg,
    paddingTop: 2,
    flexShrink: 1,
    shadowColor: colors.deepForest,
    shadowOffset: { width: 0, height: -12 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
    elevation: 16,
  },
  safe: { flexShrink: 1, minHeight: 0 },
  safeFixed: { flex: 1 },
  handleZone: {
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: -spacing.lg,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  body: { flexShrink: 1, minHeight: 0 },
  bodyScroll: { flexShrink: 1, minHeight: 0 },
  footer: { paddingTop: 10 },
  accessory: {
    backgroundColor: colors.cream,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    alignItems: "flex-end",
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
  },
  accessoryButton: {
    minHeight: 36,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: colors.deepForest,
    alignItems: "center",
    justifyContent: "center",
  },
  accessoryText: { color: colors.cream, fontSize: 13, fontWeight: "800" },
  pressed: { opacity: 0.7 },
});
