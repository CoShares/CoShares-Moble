import { useEffect, useRef } from "react";
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CoSharesSheet } from "../sheet/CoSharesSheet";
import {
  dismissBackdropOpacity,
  doubleTapTransform,
  identityTransform,
  isDoubleTap,
  isTap,
  panTransform,
  pinchTransform,
  shouldDismiss,
  UNZOOMED_SCALE,
  VIEWER_BACKDROP,
  type TouchPoint,
  type ViewerPhoto,
  type ViewerTransform,
} from "../../features/feed/feed-interactions";

/**
 * Fullscreen photo viewer (Discord-style), RN core only — gesture-handler and
 * reanimated are not installed, so pinch/pan/dismiss run on raw touch
 * tracking + Animated, the same on iOS and Android:
 * - pinch spread zooms in, pinch together zooms out (1x–4x), anchored on the
 *   fingers; lifting one finger hands off to pan/dismiss with no dead finger
 * - one-finger drag pans while zoomed
 * - one-finger drag up/down while unzoomed dismisses back to the feed
 * - double-tap zooms to the tap point / back out; ✕ and Android back close
 * Batch 9: opaque neutral-dark stage (no color bleed from the feed behind a
 * transparent modal — bright color in frame is the photo itself), no modal or
 * image fade so a cached photo opens immediately, and incremental gesture
 * math (feed-interactions) so pinch never jumps or needs a second attempt.
 */
export function PhotoViewer({ photo, onClose }: { photo: ViewerPhoto | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const scale = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  // Live transform mirrored in a ref so touch callbacks never go stale.
  const live = useRef<ViewerTransform>({ ...identityTransform });
  const gesture = useRef({
    touches: new Map<string, TouchPoint>(),
    startedAt: 0,
    startPoint: { x: 0, y: 0 } as TouchPoint,
    maxMove: 0,
    multiTouch: false,
    dismissDy: 0,
    lastMoveAt: 0,
    velocityY: 0,
    lastTap: null as { at: number; x: number; y: number } | null,
  });
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const sizeRef = useRef({ width, height });
  sizeRef.current = { width, height };

  const setTransform = (next: ViewerTransform) => {
    live.current = next;
    scale.setValue(next.scale);
    translateX.setValue(next.x);
    translateY.setValue(next.y);
  };
  const animateTo = (next: ViewerTransform) => {
    live.current = next;
    Animated.parallel([
      Animated.spring(scale, { toValue: next.scale, useNativeDriver: true, bounciness: 0 }),
      Animated.spring(translateX, { toValue: next.x, useNativeDriver: true, bounciness: 0 }),
      Animated.spring(translateY, { toValue: next.y, useNativeDriver: true, bounciness: 0 }),
      Animated.timing(fade, { toValue: 1, duration: 140, useNativeDriver: true }),
    ]).start();
  };
  const dismiss = (direction: number) => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: direction * sizeRef.current.height,
        duration: 190,
        useNativeDriver: true,
      }),
      Animated.timing(fade, { toValue: 0, duration: 190, useNativeDriver: true }),
    ]).start(() => closeRef.current());
  };

  // Fresh photo, fresh transform, fully opaque stage.
  useEffect(() => {
    if (photo) {
      setTransform({ ...identityTransform });
      fade.setValue(1);
      gesture.current.lastTap = null;
      gesture.current.touches.clear();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo?.uri]);

  const readTouches = (event: GestureResponderEvent): Map<string, TouchPoint> => {
    const next = new Map<string, TouchPoint>();
    for (const touch of event.nativeEvent.touches) {
      next.set(touch.identifier, { x: touch.pageX, y: touch.pageY });
    }
    return next;
  };

  const onTouchStart = (event: GestureResponderEvent) => {
    const g = gesture.current;
    // Grabbing mid-spring: stop and continue from where the photo actually is.
    scale.stopAnimation((value) => (live.current.scale = value));
    translateX.stopAnimation((value) => (live.current.x = value));
    translateY.stopAnimation((value) => (live.current.y = value));
    fade.stopAnimation();
    fade.setValue(1);
    const touches = readTouches(event);
    if (g.touches.size === 0) {
      g.startedAt = Date.now();
      g.maxMove = 0;
      g.multiTouch = false;
      g.dismissDy = 0;
      g.velocityY = 0;
      g.lastMoveAt = g.startedAt;
      g.startPoint = [...touches.values()][0] ?? { x: 0, y: 0 };
    }
    if (touches.size >= 2) g.multiTouch = true;
    g.touches = touches;
  };

  const onTouchMove = (event: GestureResponderEvent) => {
    const g = gesture.current;
    const prev = g.touches;
    const touches = readTouches(event);
    g.touches = touches;
    const points = [...touches.values()];
    if (points.length >= 2) {
      g.multiTouch = true;
      // Match fingers by identifier so geometry never swaps mid-pinch; the
      // first two-finger frame only seeds, later frames pinch.
      const ids = [...touches.keys()];
      const prevA = prev.get(ids[0]);
      const prevB = prev.get(ids[1]);
      if (prevA && prevB) {
        setTransform(pinchTransform(live.current, prevA, prevB, points[0], points[1], sizeRef.current));
      }
      return;
    }
    if (points.length !== 1) return;
    const point = points[0];
    g.maxMove = Math.max(
      g.maxMove,
      Math.abs(point.x - g.startPoint.x),
      Math.abs(point.y - g.startPoint.y),
    );
    const prevPoint = prev.get([...touches.keys()][0]);
    if (!prevPoint) return; // finger just landed (e.g. pinch hand-off): seed only
    const dx = point.x - prevPoint.x;
    const dy = point.y - prevPoint.y;
    const now = Date.now();
    if (now > g.lastMoveAt) g.velocityY = dy / (now - g.lastMoveAt);
    g.lastMoveAt = now;
    if (live.current.scale > UNZOOMED_SCALE) {
      setTransform(panTransform(live.current, dx, dy, sizeRef.current));
    } else if (Math.abs(point.y - g.startPoint.y) >= Math.abs(point.x - g.startPoint.x)) {
      // Unzoomed vertical drag: follow the finger toward dismissal.
      g.dismissDy += dy;
      setTransform({ scale: 1, x: 0, y: g.dismissDy });
      fade.setValue(dismissBackdropOpacity(g.dismissDy));
    }
  };

  const endGesture = (cancelled: boolean) => {
    const g = gesture.current;
    if (g.touches.size > 0) return; // fingers still down; wait for the last one
    const wasMultiTouch = g.multiTouch;
    const dismissDy = g.dismissDy;
    g.dismissDy = 0;
    g.multiTouch = false;
    if (cancelled) {
      animateTo(live.current.scale > UNZOOMED_SCALE ? live.current : { ...identityTransform });
      return;
    }
    if (!wasMultiTouch && live.current.scale <= UNZOOMED_SCALE && Math.abs(dismissDy) > 0) {
      if (shouldDismiss(dismissDy, g.velocityY, live.current.scale)) {
        dismiss(dismissDy < 0 ? -1 : 1);
      } else {
        animateTo({ ...identityTransform });
      }
      return;
    }
    if (live.current.scale <= UNZOOMED_SCALE) {
      if (!wasMultiTouch && isTap(g.maxMove, Date.now() - g.startedAt)) {
        const now = Date.now();
        if (isDoubleTap(g.lastTap, g.startPoint, now)) {
          g.lastTap = null;
          animateTo(doubleTapTransform(live.current, g.startPoint, sizeRef.current));
        } else {
          g.lastTap = { at: now, x: g.startPoint.x, y: g.startPoint.y };
        }
        return;
      }
      if (live.current.scale !== 1 || live.current.x !== 0 || live.current.y !== 0) {
        animateTo({ ...identityTransform });
      }
      return;
    }
    // Zoomed tap can double-tap back out; a zoomed drag just stays panned.
    if (!wasMultiTouch && isTap(g.maxMove, Date.now() - g.startedAt)) {
      const now = Date.now();
      if (isDoubleTap(g.lastTap, g.startPoint, now)) {
        g.lastTap = null;
        animateTo(doubleTapTransform(live.current, g.startPoint, sizeRef.current));
      } else {
        g.lastTap = { at: now, x: g.startPoint.x, y: g.startPoint.y };
      }
    }
  };

  const onTouchEnd = (event: GestureResponderEvent) => {
    const g = gesture.current;
    for (const touch of event.nativeEvent.changedTouches) g.touches.delete(touch.identifier);
    // Remaining fingers keep their last points, so pinch→pan hands off cleanly.
    endGesture(false);
  };
  const onTouchCancel = () => {
    gesture.current.touches.clear();
    endGesture(true);
  };

  if (!photo) return null;
  return (
    <CoSharesSheet visible onClose={onClose} dismissible={false} backDismissible showHandle={false} animationType="none" safeBottom={false} height="100%" maxHeight="100%" sheetStyle={{paddingHorizontal:0,paddingTop:0,borderTopLeftRadius:0,borderTopRightRadius:0,backgroundColor:VIEWER_BACKDROP}} contentStyle={{flex:1}}>
      <View style={s.root}>
        <Animated.View
          style={[s.stage, { opacity: fade }]}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchCancel}
        >
          <Animated.View style={{ transform: [{ translateX }, { translateY }, { scale }] }}>
            <Image
              source={{ uri: photo.uri, cache: "force-cache" }}
              accessibilityLabel={photo.label}
              resizeMode="contain"
              fadeDuration={0}
              style={{ width, height, backgroundColor: VIEWER_BACKDROP }}
            />
          </Animated.View>
        </Animated.View>
        <SafeAreaView edges={["top"]} style={s.chrome} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close photo"
            accessibilityHint="Returns to the feed"
            hitSlop={16}
           
            onPress={onClose}
            style={({ pressed }) => [s.close, pressed && s.closePressed]}
          >
            <Text style={s.closeText}>✕</Text>
          </Pressable>
          <Text style={s.hint}>Pinch to zoom · drag up or down to close</Text>
        </SafeAreaView>
      </View>
    </CoSharesSheet>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: VIEWER_BACKDROP },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: VIEWER_BACKDROP },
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
  closePressed: { backgroundColor: "rgba(255,255,255,0.32)" },
  closeText: { color: "#fff", fontSize: 18, fontWeight: "800" },
  hint: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "600" },
});
