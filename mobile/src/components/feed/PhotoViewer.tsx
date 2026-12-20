import { useEffect, useRef } from "react";
import {
  Animated,
  Image,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  clampPan,
  dismissBackdropOpacity,
  nextDoubleTapScale,
  pinchScale,
  shouldDismiss,
  touchDistance,
  UNZOOMED_SCALE,
  type ViewerPhoto,
} from "../../features/feed/feed-interactions";

/**
 * Fullscreen photo viewer (Discord-style), RN core only — gesture-handler and
 * reanimated are not installed, so pinch/pan/dismiss run on PanResponder +
 * Animated, which works the same on iOS and Android:
 * - pinch spread zooms in, pinch together zooms out (1x–4x)
 * - one-finger drag pans while zoomed
 * - one-finger drag up/down while unzoomed dismisses back to the feed
 * - double-tap toggles 1x / 2.5x; ✕ button and Android back also close
 */
export function PhotoViewer({ photo, onClose }: { photo: ViewerPhoto | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const scale = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const backdrop = useRef(new Animated.Value(1)).current;
  // Live gesture state mirrored in refs so PanResponder callbacks never go stale.
  const live = useRef({ scale: 1, x: 0, y: 0 });
  const gesture = useRef({
    mode: "none" as "none" | "pinch" | "pan" | "dismiss",
    startDistance: 0,
    startScale: 1,
    startX: 0,
    startY: 0,
    lastTapAt: 0,
    moved: 0,
  });
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const sizeRef = useRef({ width, height });
  sizeRef.current = { width, height };

  const setTransform = (nextScale: number, x: number, y: number) => {
    live.current = { scale: nextScale, x, y };
    scale.setValue(nextScale);
    translateX.setValue(x);
    translateY.setValue(y);
  };
  const springHome = () => {
    live.current = { scale: 1, x: 0, y: 0 };
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: 0, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true }),
      Animated.timing(backdrop, { toValue: 1, duration: 160, useNativeDriver: true }),
    ]).start();
  };
  const dismiss = (direction: number) => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: direction * sizeRef.current.height,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(backdrop, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => closeRef.current());
  };

  // Fresh photo, fresh transform.
  useEffect(() => {
    if (photo) {
      setTransform(1, 0, 0);
      backdrop.setValue(1);
      gesture.current.lastTapAt = 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo?.uri]);

  const responder = useRef(
    PanResponder.create({
      // Claim from touch-down so taps (double-tap zoom) reach release; the
      // close button is a sibling rendered above the stage, so it stays tappable.
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (event) => {
        const g = gesture.current;
        g.mode = "none";
        g.moved = 0;
        g.startScale = live.current.scale;
        g.startX = live.current.x;
        g.startY = live.current.y;
        const touches = event.nativeEvent.touches;
        g.startDistance = touches.length >= 2 ? touchDistance(touches[0], touches[1]) : 0;
      },
      onPanResponderMove: (event, state) => {
        const g = gesture.current;
        const touches = event.nativeEvent.touches;
        g.moved = Math.max(g.moved, Math.abs(state.dx), Math.abs(state.dy));
        if (touches.length >= 2) {
          if (g.mode !== "pinch") {
            g.mode = "pinch";
            g.startDistance = touchDistance(touches[0], touches[1]);
            g.startScale = live.current.scale;
            g.startX = live.current.x;
            g.startY = live.current.y;
          }
          const next = pinchScale(g.startScale, g.startDistance, touchDistance(touches[0], touches[1]));
          const { width: w, height: h } = sizeRef.current;
          setTransform(next, clampPan(g.startX, w, next), clampPan(g.startY, h, next));
          backdrop.setValue(1);
          return;
        }
        if (g.mode === "pinch") return; // one finger lifted mid-pinch; wait for release
        if (live.current.scale > UNZOOMED_SCALE) {
          g.mode = "pan";
          const { width: w, height: h } = sizeRef.current;
          setTransform(
            live.current.scale,
            clampPan(g.startX + state.dx, w, live.current.scale),
            clampPan(g.startY + state.dy, h, live.current.scale),
          );
        } else if (Math.abs(state.dy) >= Math.abs(state.dx)) {
          g.mode = "dismiss";
          setTransform(1, 0, state.dy);
          backdrop.setValue(dismissBackdropOpacity(state.dy));
        }
      },
      onPanResponderRelease: (_event, state) => {
        const g = gesture.current;
        if (g.mode === "pinch") {
          if (live.current.scale <= UNZOOMED_SCALE) springHome();
          g.mode = "none";
          return;
        }
        if (g.mode === "dismiss") {
          if (shouldDismiss(state.dy, state.vy, live.current.scale)) dismiss(state.dy < 0 ? -1 : 1);
          else springHome();
          g.mode = "none";
          return;
        }
        if (g.mode === "pan") {
          g.mode = "none";
          return;
        }
        // Tap: double-tap toggles zoom.
        if (g.moved <= 6) {
          const now = Date.now();
          if (now - g.lastTapAt < 300) {
            g.lastTapAt = 0;
            const target = nextDoubleTapScale(live.current.scale);
            live.current = { scale: target, x: 0, y: 0 };
            Animated.parallel([
              Animated.spring(scale, { toValue: target, useNativeDriver: true }),
              Animated.spring(translateX, { toValue: 0, useNativeDriver: true }),
              Animated.spring(translateY, { toValue: 0, useNativeDriver: true }),
            ]).start();
          } else {
            g.lastTapAt = now;
          }
        }
        g.mode = "none";
      },
      onPanResponderTerminate: () => {
        if (live.current.scale <= UNZOOMED_SCALE) springHome();
        gesture.current.mode = "none";
      },
    }),
  ).current;

  if (!photo) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} accessibilityViewIsModal>
      <Animated.View style={[s.backdrop, { opacity: backdrop }]} />
      <View style={s.stage} {...responder.panHandlers}>
        <Animated.View style={{ transform: [{ translateX }, { translateY }, { scale }] }}>
          <Image
            source={{ uri: photo.uri, cache: "force-cache" }}
            accessibilityLabel={photo.label}
            resizeMode="contain"
            style={{ width, height }}
          />
        </Animated.View>
      </View>
      <SafeAreaView edges={["top"]} style={s.chrome} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close photo"
          accessibilityHint="Returns to the feed"
          hitSlop={12}
          onPress={onClose}
          style={s.close}
        >
          <Text style={s.closeText}>✕</Text>
        </Pressable>
        <Text style={s.hint}>Pinch to zoom · drag up or down to close</Text>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "#000" },
  stage: { flex: 1, alignItems: "center", justifyContent: "center" },
  chrome: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 12,
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { color: "#fff", fontSize: 18, fontWeight: "800" },
  hint: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "600" },
});
