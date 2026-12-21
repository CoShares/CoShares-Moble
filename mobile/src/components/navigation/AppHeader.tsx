import { router } from "expo-router";
import { useState } from "react";
import { Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, spacing } from "@/theme/tokens";

export function AppHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  // Batch 10 fix 4: navigate, never push, to a tab route. Pushing stacked a
  // fresh copy of the tab navigator each time, which looked like the whole
  // app reloading (Derrick, Dec 21).
  const go = (href: "/(tabs)" | "/(tabs)/social" | "/(tabs)/settings") => { setMenuOpen(false); router.navigate(href); };
  return <><SafeAreaView edges={["top"]} style={styles.safe}><View style={styles.row}>
    <View style={styles.brand}><Image source={require("../../../assets/coshares-mark.png")} style={styles.mark} resizeMode="contain" /><Text style={styles.wordmark}>CoShares</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Open menu" onPress={() => setMenuOpen(true)} style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}><View style={styles.menuLine} /><View style={[styles.menuLine, styles.menuLineShort]} /></Pressable>
  </View></SafeAreaView>
  <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)} statusBarTranslucent>
    <Pressable accessibilityLabel="Close menu" style={styles.overlay} onPress={() => setMenuOpen(false)}>
      <Pressable accessibilityRole="menu" style={styles.sheet} onPress={event => event.stopPropagation()}>
        <View style={styles.sheetHandle} /><View style={styles.sheetBrand}><Image source={require("../../../assets/coshares-mark.png")} style={styles.sheetMark} resizeMode="contain" /><View><Text style={styles.sheetTitle}>CoShares</Text><Text style={styles.sheetSubtitle}>Private member access</Text></View></View>
        <Text style={styles.sectionLabel}>NAVIGATE</Text>
        <Pressable accessibilityRole="menuitem" onPress={() => go("/(tabs)")} style={({ pressed }) => [styles.menuItem, pressed && styles.itemPressed]}><Text style={styles.menuItemText}>Dashboard</Text><Text style={styles.arrow}>›</Text></Pressable>
        <Pressable accessibilityRole="menuitem" onPress={() => go("/(tabs)/social")} style={({ pressed }) => [styles.menuItem, pressed && styles.itemPressed]}><Text style={styles.menuItemText}>Social</Text><Text style={styles.arrow}>›</Text></Pressable>
        <View style={styles.divider} />
        <Pressable accessibilityRole="menuitem" onPress={() => go("/(tabs)/settings")} style={({ pressed }) => [styles.menuItem, pressed && styles.itemPressed]}><Text style={styles.menuItemText}>Profile & settings</Text><Text style={styles.arrow}>›</Text></Pressable>
      </Pressable>
    </Pressable>
  </Modal></>;
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.cream, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(40,54,24,0.08)" }, row: { minHeight: 66, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 }, mark: { width: 31, height: 31 }, wordmark: { color: colors.deepForest, fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
  menuButton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, shadowColor: colors.deepForest, shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 2 },
  menuLine: { width: 18, height: 1.5, borderRadius: 1, backgroundColor: colors.deepForest }, menuLineShort: { width: 12, marginLeft: 6 }, pressed: { opacity: 0.7, transform: [{ scale: 0.97 }] },
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(16,37,21,0.34)" }, sheet: { backgroundColor: colors.cream, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: spacing.lg, paddingTop: 12, paddingBottom: 40, shadowColor: colors.deepForest, shadowOffset: { width: 0, height: -12 }, shadowOpacity: 0.16, shadowRadius: 28, elevation: 16 },
  sheetHandle: { alignSelf: "center", width: 38, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: spacing.lg }, sheetBrand: { flexDirection: "row", alignItems: "center", gap: 13, marginBottom: spacing.xl }, sheetMark: { width: 42, height: 42 }, sheetTitle: { color: colors.deepForest, fontSize: 19, fontWeight: "800" }, sheetSubtitle: { color: colors.muted, fontSize: 11, marginTop: 3 },
  sectionLabel: { color: colors.leaf, fontSize: 10, fontWeight: "800", letterSpacing: 1.6, marginBottom: spacing.sm }, menuItem: { minHeight: 55, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 16, paddingHorizontal: spacing.md }, menuItemText: { color: colors.deepForest, fontSize: 16, fontWeight: "600" }, arrow: { color: colors.sage, fontSize: 25, fontWeight: "300" }, itemPressed: { backgroundColor: "#EFF5EA" }, divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.sm },
});
