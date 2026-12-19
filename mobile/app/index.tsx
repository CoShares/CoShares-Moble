import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { authService, restoreSession } from "@/services/auth";
import { colors, radius, spacing } from "@/theme/tokens";

export default function Welcome() {
  const [restoring, setRestoring] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { restoreSession().then(user => { if (user) router.replace("/(tabs)"); }).finally(() => setRestoring(false)); }, []);

  const login = async () => {
    try {
      setBusy(true); setError("");
      const result = await authService.signIn();
      if (result.status === "success") router.replace("/(tabs)");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "We couldn't complete sign in. Please try again.");
    } finally { setBusy(false); }
  };

  if (restoring) return <View style={styles.loading}><StatusBar style="dark" /><ActivityIndicator accessibilityLabel="Restoring secure session" color={colors.leaf} /><Text style={styles.loadingText}>Preparing your CoShares experience…</Text></View>;
  return <SafeAreaView style={styles.root}>
    <StatusBar style="dark" />
    <View style={styles.wordmarkRow}>
      <View style={styles.wordmarkDot} />
      <Text style={styles.wordmark}>CoShares</Text>
    </View>
    <View style={styles.logoWrap}>
      <Image source={require("../assets/coshares-mark.png")} resizeMode="contain" style={styles.logo} accessibilityLabel="CoShares" />
    </View>

    <View style={styles.hero}>
      <Text style={styles.eyebrow}>INVESTMENT COMMUNITY, REFINED</Text>
      <Text style={styles.heading}>Build wealth.{"\n"}Share the journey.</Text>
      <Text style={styles.copy}>One elegant place for your portfolio, your club, and the people you trust.</Text>
    </View>

    <View style={styles.actions}>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable disabled={busy} onPress={login} style={({ pressed }) => [styles.button, (pressed || busy) && styles.buttonPressed]} accessibilityRole="button">
        <Text style={styles.buttonText}>{busy ? "Opening secure access…" : "Sign up or log in"}</Text>
        <Text style={styles.buttonArrow}>→</Text>
      </Pressable>
      <Text style={styles.note}>Continue securely using email, Google, Apple, or another available sign-in method.</Text>
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cream, paddingHorizontal: spacing.lg, overflow: "hidden" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.cream, gap: spacing.md },
  loadingText: { color: colors.forest, fontSize: 14, letterSpacing: 0.3 },
  wordmarkRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingTop: spacing.md },
  wordmarkDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.leaf },
  wordmark: { color: colors.deepForest, fontSize: 19, fontWeight: "700", letterSpacing: 0.2 },
  logoWrap: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: spacing.lg },
  logo: { width: 214, height: 214 },
  hero: { paddingBottom: 44, maxWidth: 360 },
  eyebrow: { color: colors.leaf, fontSize: 11, fontWeight: "800", letterSpacing: 1.8, marginBottom: spacing.md },
  heading: { color: colors.deepForest, fontSize: 45, lineHeight: 50, fontWeight: "600", letterSpacing: -1.6 },
  copy: { color: colors.muted, fontSize: 16, lineHeight: 24, marginTop: spacing.lg, maxWidth: 330 },
  actions: { paddingBottom: spacing.lg },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18, textAlign: "center", marginBottom: spacing.md },
  button: { minHeight: 58, backgroundColor: colors.deepForest, borderRadius: radius.lg, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between", shadowColor: colors.deepForest, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.16, shadowRadius: 18, elevation: 4 },
  buttonPressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  buttonText: { color: colors.cream, fontSize: 16, fontWeight: "700", letterSpacing: 0.1 },
  buttonArrow: { color: colors.lime, fontSize: 23, fontWeight: "400" },
  note: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: spacing.md, textAlign: "center", paddingHorizontal: spacing.sm },
});

