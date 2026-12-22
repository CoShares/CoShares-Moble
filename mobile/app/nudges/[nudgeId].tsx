import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { nudgeApi } from "@/notifications/nudge-api";
import { routeForNudge, tapStampActions } from "@/notifications/nudge";
import { restoreSession } from "@/services/auth";
import { colors } from "@/theme/tokens";

// Push tap target: coshares://nudges/<nudge_id>. Fetches the record from
// the ledger, stamps acted + seen (never resolve), routes to destination.
export default function NudgeDeepLink() {
  const { nudgeId } = useLocalSearchParams<{ nudgeId: string }>();
  const handled = useRef(false);
  const identity = useQuery({
    queryKey: ["session", "current-user"],
    queryFn: restoreSession,
    staleTime: 60_000,
  });
  const inbox = useQuery({
    queryKey: ["v1", identity.data?.id, "nudge-inbox"],
    queryFn: () => nudgeApi.inbox({ limit: 50 }),
    enabled: Boolean(identity.data?.id && nudgeId),
    staleTime: 0,
    refetchOnMount: true,
  });

  useEffect(() => {
    if (handled.current || !nudgeId) return;
    if (identity.isLoading || inbox.isLoading) return;
    handled.current = true;
    const item = (inbox.data ?? []).find((entry) => entry.nudgeId === nudgeId);
    void (async () => {
      for (const action of tapStampActions()) {
        await nudgeApi.stamp(action, nudgeId).catch(() => undefined);
      }
      router.replace((item ? routeForNudge(item) : "/nudges") as never);
    })();
  }, [identity.isLoading, inbox.isLoading, inbox.data, nudgeId]);

  return (
    <View style={s.root}>
      <ActivityIndicator color={colors.teal} />
      <Text style={s.copy}>Opening your nudge…</Text>
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
  copy: { color: colors.muted, fontSize: 14, fontWeight: "700" },
});
