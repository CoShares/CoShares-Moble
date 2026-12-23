import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SoloShell } from "@/components/solo/SoloShell";
import { SettingsGrid, SettingsGridCard } from "@/components/settings/SettingsCards";
import { resolveElite, resolveSoloMembership } from "@/features/upsell/membership";
import { cosharesApi as mobileApi } from "@/services/api";
import { colors } from "@/theme/tokens";
import { showErrorBanner } from "@/query/banner";
import { formatTimestamp } from "@/presentation/dates";

// Batch 22 (Derrick, Dec 23): Solo More uses the Circle More card layout,
// with only Portfolio and Billing cards. Portfolio opens Accounts.
export default function SoloMore() {
  const overview = useQuery({ queryKey: ["v1", "solo", "overview"], queryFn: mobileApi.soloOverview });
  const billing = useQuery({ queryKey: ["v1", "billing"], queryFn: mobileApi.billingStatus, retry: false });
  const soloSub = useQuery({ queryKey: ["v1", "solo", "subscription"], queryFn: mobileApi.soloSubscription, retry: false });
  const brokerage = useQuery({ queryKey: ["v1", "solo", "brokerage"], queryFn: mobileApi.soloBrokerage, retry: false });
  const shared = brokerage.data?.brokerages ?? [];
  const accountCount = shared.length
    ? shared.flatMap((item) => item.accounts).filter((item) => item.selected).length
    : overview.data?.brokerage.accountCount ?? 0;
  const connected = shared.length > 0 || !!overview.data?.brokerage.connected;
  const brokerageName = shared.map((item) => item.name).join(" + ") || overview.data?.brokerage.brokerageName || "Brokerage";
  const lastSynced = shared.map((item) => item.lastSynced).filter((value): value is string => !!value).sort().at(-1) || overview.data?.brokerage.lastSynced;
  const membership = resolveSoloMembership({
    solo: soloSub.data?.subscription,
    billing: billing.data?.subscription,
    overview: overview.data?.subscription,
  });
  const elite = membership.state === "elite";
  return (
    <SoloShell active="more" eyebrow="SOLO SETTINGS" title="Your space, your terms." copy="Manage your private portfolio identity, connected accounts, and membership.">
      {showErrorBanner(overview) && showErrorBanner(brokerage) && showErrorBanner(billing) ? (
        <Pressable onPress={() => { void overview.refetch(); void brokerage.refetch(); void billing.refetch(); void soloSub.refetch(); }} style={styles.error}>
          <Text style={styles.errorText}>Settings unavailable. Tap to retry.</Text>
        </Pressable>
      ) : null}
      <View style={styles.status}>
        <Text style={styles.statusLabel}>ACCOUNT STATUS</Text>
        <Text style={styles.statusValue}>{overview.isLoading && brokerage.isLoading ? "Loading…" : connected ? `${brokerageName} connected` : "No brokerage connected"}</Text>
        <Text style={styles.statusCopy}>{formatTimestamp(lastSynced) ? `Last synced ${formatTimestamp(lastSynced)}` : membership.state === "unknown" ? "Membership status unavailable" : `${membership.label} membership`}</Text>
      </View>
      <SettingsGrid>
        <SettingsGridCard
          glyph="◉"
          title="Portfolio"
          copy={`${accountCount} selected ${accountCount === 1 ? "account" : "accounts"} · brokerage connections`}
          onPress={() => router.push("/solo/accounts" as never)}
        />
        <SettingsGridCard
          glyph="◌"
          title="Billing"
          copy={membership.state === "unknown" ? "Membership status unavailable" : `${membership.label} membership`}
          onPress={() => router.push("/solo/billing" as never)}
        />
      </SettingsGrid>
    </SoloShell>
  );
}
const styles = StyleSheet.create({
  error: { padding: 13, borderRadius: 16, backgroundColor: "#FFF2EF", marginTop: 16 },
  errorText: { color: colors.danger, fontSize: 11, fontWeight: "700" },
  status: { padding: 19, borderRadius: 22, backgroundColor: colors.deepForest, marginTop: 24 },
  statusLabel: { color: colors.sage, fontSize: 9, fontWeight: "900", letterSpacing: 1.3 },
  statusValue: { color: colors.cream, fontSize: 18, fontWeight: "800", marginTop: 8 },
  statusCopy: { color: "#BBC4B5", fontSize: 10, marginTop: 5 },
});
