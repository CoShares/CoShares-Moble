import { useMemo, useState } from "react";
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NetworkMember } from "@contracts/v1";
import { cosharesApi } from "@/services/api";
import { filterNetworkMembers } from "@/features/dashboard/network";
import { colors } from "@/theme/tokens";

// Batch 10 fix 5 (Derrick, Dec 21 2026): Network Size as quick adds.
// Searchable, emails shown, an Invite to button per person, and a picker
// of the environments he is in or administers. Circle invites write
// through the same manageCircle inviteMember ledger action the Circle
// settings screen uses, so web and mobile stay in sync. There is no
// verified Club invite action on mobile yet, so Clubs say so plainly
// instead of pretending an invite was sent.
export type InviteEnvironment = {
  id: string;
  name: string;
  role: string;
  kind: "circle" | "club";
};

export function NetworkSheet({
  visible,
  close,
  networkSize,
  members,
  environments,
}: {
  visible: boolean;
  close: () => void;
  networkSize?: number;
  members: NetworkMember[];
  environments: InviteEnvironment[];
}) {
  const [query, setQuery] = useState("");
  const [openFor, setOpenFor] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [sent, setSent] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const shown = useMemo(
    () => filterNetworkMembers(members, query),
    [members, query],
  );

  const invite = async (member: NetworkMember, environment: InviteEnvironment) => {
    if (!member.contactEmail || busy) return;
    const key = `${member.id || member.name}:${environment.id}`;
    setBusy(key);
    setError("");
    try {
      await cosharesApi.manageCircle(environment.id, {
        action: "inviteMember",
        email: member.contactEmail,
        role: "member",
      });
      setSent((current) => ({
        ...current,
        [key]: `Invited to ${environment.name}`,
      }));
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The invitation could not be sent.",
      );
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
    >
      <View style={s.overlay}>
        <Pressable accessibilityLabel="Close" style={s.backdrop} onPress={close} />
        <SafeAreaView edges={["bottom"]} style={s.sheetSafe}>
          <View style={s.sheet}>
            <View style={s.handle} />
            <Text style={s.eyebrow}>YOUR NETWORK</Text>
            <Text style={s.title}>{networkSize ?? members.length} connections</Text>
            <Text style={s.copy}>
              People who share a Club or Circle with you. Invite anyone here
              into another of your environments.
            </Text>
            <TextInput
              accessibilityLabel="Search your network"
              value={query}
              onChangeText={setQuery}
              placeholder="Search name, email, or group"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              style={s.search}
            />
            {error ? (
              <Text accessibilityRole="alert" style={s.error}>
                {error}
              </Text>
            ) : null}
            {members.length ? (
              <FlatList
                style={s.list}
                data={shown}
                keyExtractor={(member, index) =>
                  member.id || `${member.name}-${index}`
                }
                showsVerticalScrollIndicator={false}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                initialNumToRender={12}
                windowSize={7}
                ListEmptyComponent={
                  <View style={s.empty}>
                    <Text style={s.emptyTitle}>No matches</Text>
                    <Text style={s.emptyCopy}>
                      Nobody in your network matches “{query.trim()}”.
                    </Text>
                  </View>
                }
                renderItem={({ item: member }) => {
                  const personKey = member.id || member.name;
                  const open = openFor === personKey;
                  return (
                    <View style={s.rowWrap}>
                      <View style={s.row}>
                        {member.avatarUrl ? (
                          <Image
                            source={{ uri: member.avatarUrl, cache: "force-cache" }}
                            style={s.avatar}
                          />
                        ) : (
                          <View style={s.avatarFallback}>
                            <Text style={s.initial}>
                              {member.name.trim().charAt(0).toUpperCase() || "C"}
                            </Text>
                          </View>
                        )}
                        <View style={s.rowBody}>
                          <Text style={s.name}>{member.name}</Text>
                          {member.contactEmail ? (
                            <Text style={s.email}>{member.contactEmail}</Text>
                          ) : (
                            <Text style={s.meta}>No email on file yet</Text>
                          )}
                          {member.sharedGroups.length ? (
                            <Text style={s.meta}>
                              {member.sharedGroups.join(" · ")}
                            </Text>
                          ) : null}
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Invite ${member.name} to an environment`}
                          accessibilityState={{ expanded: open }}
                          disabled={!member.contactEmail}
                          onPress={() => setOpenFor(open ? undefined : personKey)}
                          style={({ pressed }) => [
                            s.inviteButton,
                            !member.contactEmail && s.disabled,
                            pressed && s.pressed,
                          ]}
                        >
                          <Text style={s.inviteText}>Invite to</Text>
                        </Pressable>
                      </View>
                      {open ? (
                        <View style={s.picker}>
                          {environments.length ? (
                            environments.map((environment) => {
                              const key = `${personKey}:${environment.id}`;
                              const done = sent[key];
                              const unavailable = environment.kind === "club";
                              return (
                                <Pressable
                                  key={key}
                                  accessibilityRole="button"
                                  accessibilityLabel={
                                    unavailable
                                      ? `${environment.name} invitations are on the web platform for now`
                                      : `Invite ${member.name} to ${environment.name}`
                                  }
                                  disabled={unavailable || Boolean(done) || busy === key}
                                  onPress={() => void invite(member, environment)}
                                  style={({ pressed }) => [
                                    s.envRow,
                                    pressed && s.pressed,
                                    (unavailable || done) && s.envMuted,
                                  ]}
                                >
                                  <View style={s.rowBody}>
                                    <Text style={s.envName}>{environment.name}</Text>
                                    <Text style={s.meta}>
                                      {environment.kind === "circle"
                                        ? "Circle"
                                        : "Club"}
                                      {environment.role
                                        ? ` · ${environment.role}`
                                        : ""}
                                    </Text>
                                  </View>
                                  <Text style={s.envAction}>
                                    {done
                                      ? "Invited ✓"
                                      : busy === key
                                        ? "Sending…"
                                        : unavailable
                                          ? "Web only"
                                          : "Invite"}
                                  </Text>
                                </Pressable>
                              );
                            })
                          ) : (
                            <Text style={s.meta}>
                              Join or create a Circle first, then invite from
                              here.
                            </Text>
                          )}
                          {environments.some((item) => item.kind === "club") ? (
                            <Text style={s.note}>
                              Club invitations still run on the web platform.
                              Circle invitations send from here and show on web
                              right away.
                            </Text>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  );
                }}
              />
            ) : (
              <View style={s.empty}>
                <Text style={s.emptyTitle}>
                  {networkSize ? `${networkSize} connections` : "No connections yet"}
                </Text>
                <Text style={s.emptyCopy}>
                  Your people will appear here as you share Clubs and Circles
                  with them.
                </Text>
              </View>
            )}
            <Text style={s.sheetNote}>
              Calculated from your current CoShares records
            </Text>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(16,37,21,0.34)" },
  backdrop: { flex: 1 },
  sheetSafe: { backgroundColor: colors.cream, borderTopLeftRadius: 30, borderTopRightRadius: 30 },
  sheet: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 26, maxHeight: "88%" },
  handle: { alignSelf: "center", width: 38, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 18 },
  eyebrow: { color: colors.leaf, fontSize: 10, fontWeight: "800", letterSpacing: 1.7 },
  title: { color: colors.deepForest, fontSize: 30, fontWeight: "700", letterSpacing: -0.8, marginTop: 8 },
  copy: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 9, maxWidth: 345 },
  search: { minHeight: 52, borderRadius: 17, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, color: colors.deepForest, fontSize: 14, backgroundColor: colors.white, marginTop: 18 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginTop: 12 },
  list: { maxHeight: 420, marginTop: 8 },
  rowWrap: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: 13, paddingVertical: 13 },
  avatar: { width: 46, height: 46, borderRadius: 15, backgroundColor: "#EFF5EA" },
  avatarFallback: { width: 46, height: 46, borderRadius: 15, backgroundColor: "#EFF5EA", alignItems: "center", justifyContent: "center" },
  initial: { color: colors.olive, fontSize: 17, fontWeight: "800" },
  rowBody: { flex: 1 },
  name: { color: colors.deepForest, fontSize: 15, fontWeight: "800" },
  email: { color: colors.teal, fontSize: 12, fontWeight: "700", marginTop: 3 },
  meta: { color: colors.muted, fontSize: 11, marginTop: 3 },
  inviteButton: { minHeight: 38, borderRadius: 19, backgroundColor: colors.forest, paddingHorizontal: 15, alignItems: "center", justifyContent: "center" },
  inviteText: { color: colors.cream, fontSize: 12, fontWeight: "800" },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.99 }] },
  picker: { paddingLeft: 59, paddingBottom: 14, gap: 8 },
  envRow: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 11 },
  envMuted: { opacity: 0.65 },
  envName: { color: colors.deepForest, fontSize: 13, fontWeight: "800" },
  envAction: { color: colors.olive, fontSize: 11, fontWeight: "900" },
  note: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 2 },
  empty: { marginTop: 24, padding: 18, borderRadius: 20, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  emptyTitle: { color: colors.deepForest, fontSize: 16, fontWeight: "800" },
  emptyCopy: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  sheetNote: { color: colors.muted, fontSize: 10, textAlign: "center", marginTop: 17 },
});
