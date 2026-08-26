import Constants from "expo-constants";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { AuthCallbackError } from "@/auth/callback";
import { beginHostedLogin, restoreSession } from "@/auth/session";
import { colors, radius, spacing } from "@/theme/tokens";

export default function Welcome() {
  const [restoring, setRestoring] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { restoreSession().then(user => { if (user) router.replace("/(tabs)"); }).finally(() => setRestoring(false)); }, []);

  const login = async () => {
    try {
      setBusy(true); setError("");
      const url = Constants.expoConfig?.extra?.hostedLoginUrl;
      if (!url || typeof url !== "string") throw new Error("Hosted login is not configured");
      const result = await beginHostedLogin(url);
      if (result.status === "mfa_required") router.replace("/mfa");
    } catch (caught) {
      setError(caught instanceof AuthCallbackError ? caught.message : "We couldn't complete sign in. Check your details and try again.");
    } finally { setBusy(false); }
  };

  if (restoring) return <View style={styles.root}><ActivityIndicator accessibilityLabel="Restoring secure session" color={colors.olive} /><Text style={styles.copy}>Checking your secure sessionâ€¦</Text></View>;
  return <View style={styles.root}>
    <Text style={styles.brand}>CoShares</Text>
    <Text style={styles.copy}>Sign in securely with your existing CoShares account.</Text>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <Pressable disabled={busy} onPress={login} style={({ pressed }) => [styles.button, (pressed || busy) && styles.buttonDisabled]} accessibilityRole="button">
      <Text style={styles.buttonText}>{busy ? "Opening secure sign inâ€¦" : "Continue to secure sign in"}</Text>
    </Pressable>
    <Text style={styles.note}>Your password and verification code are entered only on CoShares' hosted sign-in pages and this verification screen. They are never logged.</Text>
  </View>;
}

const styles = StyleSheet.create({ root: { flex: 1, justifyContent: "center", padding: spacing.xl, backgroundColor: colors.cream }, brand: { color: colors.forest, fontSize: 38, fontWeight: "800", textAlign: "center" }, copy: { color: colors.muted, textAlign: "center", marginVertical: spacing.lg }, error: { color: colors.danger, textAlign: "center", marginBottom: spacing.md }, button: { backgroundColor: colors.olive, borderRadius: radius.md, padding: spacing.md }, buttonDisabled: { opacity: 0.65 }, buttonText: { color: colors.white, textAlign: "center", fontWeight: "700" }, note: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: spacing.md, textAlign: "center" } });

