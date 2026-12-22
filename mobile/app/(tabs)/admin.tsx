import { useQuery } from "@tanstack/react-query";
import { Redirect } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { cosharesApi as mobileApi } from "@/services/api";
import { canEnterPlatformAdmin } from "@/auth/platform-access";
import { ShellPlaceholder } from "@/components/navigation/ShellPlaceholder";
import { colors } from "@/theme/tokens";

export default function PlatformAdmin() {
  const access = useQuery({ queryKey: ["v1", "platform-access"], queryFn: mobileApi.platformAccess, retry: false });
  if (access.isLoading) return <View style={styles.loading}><ActivityIndicator color={colors.leaf} accessibilityLabel="Verifying Platform Admin access" /></View>;
  if (!canEnterPlatformAdmin(access.data?.allowed)) return <Redirect href="/(tabs)" />;
  return <ShellPlaceholder eyebrow="SUPER ADMIN" title="Platform Admin" description="A considered native entry point for secure platform oversight." cardTitle="Administrative workspace" cardCopy="Platform administration lives on the CoShares web platform, where the full ledger tools are available.." tone="dark" />;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.cream },
});
