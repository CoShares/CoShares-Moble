import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "@/theme/tokens";
export function ScreenState({ loading, error, empty, onRetry, children }: { loading?: boolean; error?: string; empty?: string; onRetry?: () => void; children: React.ReactNode }) {
  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.olive} accessibilityLabel="Loading" /></View>;
  if (error) return <View style={styles.center}><Text style={styles.error}>{error}</Text>{onRetry && <Pressable onPress={onRetry} accessibilityRole="button"><Text style={styles.retry}>Try again</Text></Pressable>}</View>;
  if (empty) return <View style={styles.center}><Text style={styles.muted}>{empty}</Text></View>;
  return <>{children}</>;
}
const styles = StyleSheet.create({ center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg }, error: { color: colors.danger, textAlign: "center" }, muted: { color: colors.muted, textAlign: "center" }, retry: { color: colors.olive, fontWeight: "700", marginTop: spacing.md } });
