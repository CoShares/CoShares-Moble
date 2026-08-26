import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { clearPendingAuthentication, completeMfa, sendMfaCode } from "@/auth/session";
import { isValidMfaCode } from "@/auth/callback";
import { colors, radius, spacing } from "@/theme/tokens";

export default function MfaScreen() {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<"sending" | "sent" | "verifying" | "error">("sending");
  const [message, setMessage] = useState("Sending a verification codeâ€¦");

  const send = async () => {
    try { setStatus("sending"); setMessage("Sending a verification codeâ€¦"); await sendMfaCode(); setStatus("sent"); setMessage("Enter the six-digit code sent to your CoShares account email."); }
    catch (error) { setStatus("error"); setMessage(error instanceof Error ? error.message : "We couldn't send a code. Please try again."); }
  };
  useEffect(() => { void send(); }, []);

  const verify = async () => {
    try { setStatus("verifying"); setMessage("Verifyingâ€¦"); await completeMfa(code); router.replace("/(tabs)"); }
    catch (error) { setCode(""); setStatus("error"); setMessage(error instanceof Error ? error.message : "That code was not accepted. Please try again."); }
  };
  const cancel = async () => { await clearPendingAuthentication(); router.replace("/"); };

  return <View style={styles.root}>
    <Text style={styles.title}>Verify your identity</Text>
    <Text accessibilityRole={status === "error" ? "alert" : "text"} style={[styles.message, status === "error" && styles.error]}>{message}</Text>
    <TextInput value={code} onChangeText={value => setCode(value.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={6} editable={status !== "sending" && status !== "verifying"} accessibilityLabel="Six-digit verification code" style={styles.input} />
    <Pressable disabled={!isValidMfaCode(code) || status === "verifying" || status === "sending"} onPress={verify} style={({ pressed }) => [styles.primary, (pressed || !isValidMfaCode(code) || status === "verifying" || status === "sending") && styles.disabled]}><Text style={styles.primaryText}>{status === "verifying" ? "Verifyingâ€¦" : "Verify code"}</Text></Pressable>
    <Pressable disabled={status === "sending" || status === "verifying"} onPress={send} style={styles.secondary}><Text style={styles.secondaryText}>Send a new code</Text></Pressable>
    <Pressable onPress={cancel} style={styles.secondary}><Text style={styles.secondaryText}>Cancel sign in</Text></Pressable>
    <Text style={styles.note}>Codes expire after ten minutes. Repeated attempts and resends are limited by CoShares.</Text>
  </View>;
}

const styles = StyleSheet.create({ root: { flex: 1, justifyContent: "center", padding: spacing.xl, backgroundColor: colors.cream }, title: { color: colors.forest, fontSize: 28, fontWeight: "800", textAlign: "center" }, message: { color: colors.muted, textAlign: "center", marginVertical: spacing.lg, minHeight: 44 }, error: { color: colors.danger }, input: { backgroundColor: colors.white, borderColor: colors.sage, borderWidth: 1, borderRadius: radius.md, color: colors.forest, fontSize: 30, fontWeight: "700", letterSpacing: 12, padding: spacing.md, textAlign: "center" }, primary: { backgroundColor: colors.olive, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.lg }, disabled: { opacity: 0.5 }, primaryText: { color: colors.white, textAlign: "center", fontWeight: "700" }, secondary: { padding: spacing.md }, secondaryText: { color: colors.olive, textAlign: "center", fontWeight: "700" }, note: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: spacing.sm } });

