import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, spacing } from "@/theme/tokens";

const destinations = {
  clubs: { eyebrow: "CLUB ENVIRONMENT", title: "Active Clubs", copy: "Your native Club workspace will begin here.", detail: "Club membership, activity, and authorized portfolio experiences will be designed in this view." },
  circles: { eyebrow: "CIRCLE ENVIRONMENT", title: "Active Circles", copy: "Your research communities will begin here.", detail: "Private Circle conversations and privacy-filtered shared insights will be designed in this view." },
  solo: { eyebrow: "SOLO ENVIRONMENT", title: "My Portfolio", copy: "Your individual investing experience will begin here.", detail: "Your private Solo portfolio and read-only investment detail will be designed in this view." },
} as const;

export default function EnvironmentPlaceholder() {
  const params = useLocalSearchParams<{ destination?: string; selection?: string }>();
  const content = destinations[params.destination as keyof typeof destinations] ?? destinations.solo;
  return <View style={styles.root}><SafeAreaView edges={["top"]} style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={({ pressed }) => [styles.back, pressed && styles.pressed]}><Text style={styles.backText}>‹</Text></Pressable><Text style={styles.headerTitle}>CoShares</Text><View style={styles.balance} /></SafeAreaView>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}><Text style={styles.eyebrow}>{content.eyebrow}</Text><Text style={styles.title}>{params.selection || content.title}</Text><Text style={styles.copy}>{content.copy}</Text>
      <View style={styles.canvas}><View style={styles.mark}><View style={styles.markCore} /></View><Text style={styles.canvasTitle}>A dedicated native environment</Text><Text style={styles.canvasCopy}>{content.detail}</Text><View style={styles.rule} /><Text style={styles.note}>No live data is connected in this placeholder.</Text></View>
    </ScrollView></View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cream }, header: { minHeight: 108, paddingHorizontal: spacing.lg, paddingBottom: 14, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(40,54,24,0.08)" },
  back: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, backText: { color: colors.deepForest, fontSize: 32, lineHeight: 34, fontWeight: "300", marginTop: -2 }, headerTitle: { color: colors.deepForest, fontSize: 17, fontWeight: "800", paddingBottom: 10 }, balance: { width: 42 }, pressed: { opacity: 0.65 },
  content: { paddingHorizontal: spacing.lg, paddingTop: 34, paddingBottom: 60 }, eyebrow: { color: colors.leaf, fontSize: 10, fontWeight: "800", letterSpacing: 1.8 }, title: { color: colors.deepForest, fontSize: 39, lineHeight: 46, fontWeight: "700", letterSpacing: -1.3, marginTop: 9 }, copy: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 10 },
  canvas: { minHeight: 360, marginTop: 38, borderRadius: 30, padding: spacing.lg, backgroundColor: colors.deepForest, justifyContent: "flex-end", shadowColor: colors.deepForest, shadowOffset: { width: 0, height: 16 }, shadowOpacity: 0.17, shadowRadius: 28, elevation: 5 }, mark: { width: 92, height: 92, borderRadius: 46, borderWidth: 1, borderColor: "rgba(185,230,107,0.45)", alignItems: "center", justifyContent: "center", marginBottom: 58 }, markCore: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.lime }, canvasTitle: { color: colors.cream, fontSize: 22, fontWeight: "800", letterSpacing: -0.4 }, canvasCopy: { color: "#C7CDBF", fontSize: 13, lineHeight: 20, marginTop: 9 }, rule: { height: StyleSheet.hairlineWidth, backgroundColor: "rgba(255,255,255,0.16)", marginVertical: spacing.lg }, note: { color: colors.sage, fontSize: 11, fontWeight: "600" },
});
