import { ScrollView, StyleSheet, Text, View } from "react-native";
import { AppHeader } from "./AppHeader";
import { colors, spacing } from "@/theme/tokens";

type Props = { eyebrow: string; title: string; description: string; cardTitle: string; cardCopy: string; tone?: "light" | "dark" };

export function ShellPlaceholder({ eyebrow, title, description, cardTitle, cardCopy, tone = "light" }: Props) {
  const dark = tone === "dark";
  return <View style={styles.root}><AppHeader /><ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <Text style={styles.eyebrow}>{eyebrow}</Text><Text style={styles.title}>{title}</Text><Text style={styles.description}>{description}</Text>
    <View style={[styles.card, dark && styles.cardDark]}><View style={[styles.focus, dark && styles.focusDark]}><View style={[styles.focusCore, dark && styles.focusCoreDark]} /></View><Text style={[styles.cardTitle, dark && styles.textOnDark]}>{cardTitle}</Text><Text style={[styles.cardCopy, dark && styles.copyOnDark]}>{cardCopy}</Text></View>
    <View style={styles.secondary}><View style={styles.secondaryLine} /><View style={[styles.secondaryLine, styles.secondaryLineShort]} /></View>
  </ScrollView></View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cream }, content: { paddingHorizontal: spacing.lg, paddingTop: 30, paddingBottom: 120 }, eyebrow: { color: colors.leaf, fontSize: 10, fontWeight: "800", letterSpacing: 1.8 }, title: { color: colors.deepForest, fontSize: 38, lineHeight: 44, fontWeight: "700", letterSpacing: -1.3, marginTop: 9 }, description: { color: colors.muted, fontSize: 15, lineHeight: 23, maxWidth: 350, marginTop: 10 },
  card: { minHeight: 270, marginTop: 34, padding: spacing.lg, borderRadius: 28, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, justifyContent: "flex-end", shadowColor: colors.deepForest, shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.07, shadowRadius: 24, elevation: 3 }, cardDark: { backgroundColor: colors.deepForest, borderColor: colors.deepForest, shadowOpacity: 0.19 },
  focus: { width: 86, height: 86, borderRadius: 43, borderWidth: 1, borderColor: colors.sage, alignItems: "center", justifyContent: "center", marginBottom: 38 }, focusDark: { borderColor: "rgba(185,230,107,0.48)" }, focusCore: { width: 29, height: 29, borderRadius: 15, backgroundColor: colors.leaf }, focusCoreDark: { backgroundColor: colors.lime }, cardTitle: { color: colors.deepForest, fontSize: 21, fontWeight: "800", letterSpacing: -0.4 }, cardCopy: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: spacing.sm, maxWidth: 310 }, textOnDark: { color: colors.cream }, copyOnDark: { color: "#C7CDBF" },
  secondary: { marginTop: spacing.md, minHeight: 88, padding: spacing.lg, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.52)", borderWidth: 1, borderColor: colors.border, gap: 10 }, secondaryLine: { width: "46%", height: 8, borderRadius: 4, backgroundColor: "#E0E5DA" }, secondaryLineShort: { width: "30%", opacity: 0.7 },
});
