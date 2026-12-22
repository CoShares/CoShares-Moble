import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "@/theme/tokens";
export default function NotFound() {
  return (
    <View style={s.root}>
      <Text style={s.eyebrow}>COSHARES</Text>
      <Text style={s.title}>That page is not here.</Text>
      <Text style={s.copy}>The link may have moved. Your account and groups are exactly where you left them.</Text>
      <Pressable accessibilityRole="button" onPress={() => router.replace("/(tabs)")} style={s.button}>
        <Text style={s.buttonText}>Back to Dashboard</Text>
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cream, alignItems: "center", justifyContent: "center", padding: spacing.lg },
  eyebrow: { color: colors.teal, fontSize: 10, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: colors.deepForest, fontSize: 24, fontWeight: "800", marginTop: 10, textAlign: "center" },
  copy: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 8, textAlign: "center", maxWidth: 300 },
  button: { marginTop: 20, backgroundColor: colors.deepForest, borderRadius: 16, paddingHorizontal: 24, paddingVertical: 13 },
  buttonText: { color: colors.white, fontSize: 14, fontWeight: "800" },
});
