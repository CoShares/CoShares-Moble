import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useMemo } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { nudgeApi } from "@/notifications/nudge-api";
import { routeForNudge, tapStampActions, type NudgeItem } from "@/notifications/nudge";
import { restoreSession } from "@/services/auth";
import { colors, spacing } from "@/theme/tokens";

// Nudge inbox: the same ledger records web shows. Badge equals unseen
// count; opening stamps seen; tapping stamps acted + seen and deep-links.
// Nothing here resolves — the sweep resolves when the fix lands.
export default function NudgeInbox() {
  const queryClient = useQueryClient();
  const identity = useQuery({
    queryKey: ["session", "current-user"],
    queryFn: restoreSession,
    staleTime: 60_000,
  });
  const userId = identity.data?.id;
  const inbox = useQuery({
    queryKey: ["v1", userId, "nudge-inbox"],
    queryFn: () => nudgeApi.inbox({ limit: 50 }),
    enabled: Boolean(userId),
    staleTime: 15_000,
    refetchOnMount: true,
  });
  const badge = useQuery({
    queryKey: ["v1", userId, "nudge-badge"],
    queryFn: () => nudgeApi.badge(),
    enabled: Boolean(userId),
    staleTime: 15_000,
    refetchOnMount: true,
  });

  const stamp = useMutation({
    mutationFn: async (input: {
      action: "seen" | "acted" | "dismiss";
      nudgeId: string;
    }) => nudgeApi.stamp(input.action, input.nudgeId),
    onSettled: (_data, _error, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["v1", userId, "nudge-badge"] });
      if (variables.action === "dismiss") {
        void queryClient.invalidateQueries({ queryKey: ["v1", userId, "nudge-inbox"] });
      }
    },
  });

  const items = useMemo(() => inbox.data ?? [], [inbox.data]);

  // Opening the inbox marks what is on screen as seen, once per load.
  useEffect(() => {
    const unseen = items.filter(
      (item) => item.status === "sent" || item.status === "pending",
    );
    for (const item of unseen.slice(0, 20)) {
      stamp.mutate({ action: "seen", nudgeId: item.nudgeId });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inbox.dataUpdatedAt]);

  const open = (item: NudgeItem) => {
    for (const action of tapStampActions()) {
      stamp.mutate({ action, nudgeId: item.nudgeId });
    }
    router.push(routeForNudge(item) as never);
  };

  const unread = badge.data ? badge.data.unread + badge.data.mentorUnread : 0;

  return (
    <View style={s.root}>
      <SafeAreaView edges={["top"]} style={s.safe}>
        <View style={s.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => router.back()}
            style={s.back}
          >
            <Text style={s.backText}>‹</Text>
          </Pressable>
          <View>
            <Text style={s.headerTitle}>Nudges</Text>
            <Text style={s.headerSub}>
              {badge.isLoading ? "CHECKING" : unread > 0 ? `${unread} NEW` : "ALL CAUGHT UP"}
            </Text>
          </View>
          <View style={s.headerSpacer} />
        </View>
      </SafeAreaView>
      {inbox.isLoading ? (
        <ActivityIndicator color={colors.teal} style={{ marginTop: 48 }} />
      ) : inbox.isError && !inbox.data ? (
        <View style={s.empty}>
          <Text style={s.emptyTitle}>Nudges could not load</Text>
          <Text style={s.emptyCopy}>
            Your records are safe in the ledger. Pull to try again.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void inbox.refetch()}
            style={s.retry}
          >
            <Text style={s.retryText}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.nudgeId}
          contentContainerStyle={s.content}
          refreshControl={
            <RefreshControl
              refreshing={inbox.isRefetching}
              onRefresh={() => void inbox.refetch()}
              tintColor={colors.olive}
            />
          }
          ListHeaderComponent={
            <>
              <Text style={s.eyebrow}>YOUR NEXT MOVES</Text>
              <Text style={s.title}>Small nudges.{"\n"}Real progress.</Text>
              <Text style={s.copy}>
                Reminders from your groups and your account, kept in sync
                with the web platform.
              </Text>
            </>
          }
          ListEmptyComponent={
            <View style={s.emptyCard}>
              <Text style={s.emptyTitle}>Nothing needs you right now</Text>
              <Text style={s.emptyCopy}>
                When a group or your account needs attention, it will
                appear here.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.title}. ${item.body}`}
              onPress={() => open(item)}
              style={({ pressed }) => [s.card, pressed && s.pressed]}
            >
              <View style={s.cardTop}>
                <Text style={s.cardEyebrow}>
                  {(item.environmentName ??
                    (item.audience === "mentor" ? "Check-in" : "CoShares")
                  ).toUpperCase()}
                </Text>
                {item.severity !== "info" ? (
                  <Text style={s.severity}>
                    {item.severity === "urgent" ? "URGENT" : "ACTION"}
                  </Text>
                ) : null}
              </View>
              <Text style={s.cardTitle}>{item.title}</Text>
              {item.body ? <Text style={s.cardBody}>{item.body}</Text> : null}
              <View style={s.cardFoot}>
                <Text style={s.cardDate}>
                  {item.sentAt
                    ? new Date(item.sentAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })
                    : ""}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Dismiss ${item.title}`}
                  hitSlop={10}
                  onPress={() =>
                    stamp.mutate({ action: "dismiss", nudgeId: item.nudgeId })
                  }
                >
                  <Text style={s.dismiss}>Dismiss</Text>
                </Pressable>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cream },
  safe: {
    backgroundColor: colors.cream,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  header: {
    height: 70,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  backText: {
    fontSize: 34,
    lineHeight: 36,
    color: colors.deepForest,
    fontWeight: "300",
    marginTop: -4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.deepForest,
    textAlign: "center",
  },
  headerSub: {
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 1.5,
    color: colors.teal,
    textAlign: "center",
    marginTop: 3,
  },
  headerSpacer: { width: 44 },
  content: { paddingHorizontal: spacing.lg, paddingTop: 30, paddingBottom: 50 },
  eyebrow: { color: colors.teal, fontSize: 10, fontWeight: "800", letterSpacing: 1.8 },
  title: {
    color: colors.deepForest,
    fontSize: 35,
    lineHeight: 42,
    fontWeight: "700",
    letterSpacing: -1.2,
    marginTop: 9,
  },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 10 },
  card: {
    marginTop: 14,
    borderRadius: 24,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
  },
  pressed: { opacity: 0.75 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardEyebrow: { color: colors.olive, fontSize: 9, fontWeight: "900", letterSpacing: 1.5 },
  severity: { color: colors.teal, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  cardTitle: { color: colors.deepForest, fontSize: 16, fontWeight: "800", marginTop: 7 },
  cardBody: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5 },
  cardFoot: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
  },
  cardDate: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  dismiss: { color: colors.olive, fontSize: 12, fontWeight: "800" },
  empty: { padding: spacing.lg, alignItems: "center", marginTop: 40 },
  emptyCard: {
    marginTop: 24,
    borderRadius: 24,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 22,
  },
  emptyTitle: { color: colors.deepForest, fontSize: 17, fontWeight: "800" },
  emptyCopy: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  retry: {
    marginTop: 18,
    backgroundColor: colors.deepForest,
    borderRadius: 16,
    paddingHorizontal: 22,
    paddingVertical: 13,
  },
  retryText: { color: colors.white, fontSize: 14, fontWeight: "800" },
});
