// Batch 22: the Circle More card layout, shared so Solo and Club settings
// match it (Derrick, Dec 23: Circle layout preferred), plus admin
// notification controls on the existing nudge preferences API — saved
// only when the ledger read-back matches, rolled back otherwise.
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { nudgeApi } from "@/notifications/nudge-api";
import type { NudgePreferences } from "@/notifications/nudge";
import { colors } from "@/theme/tokens";

export function SettingsGrid({ children }: { children: React.ReactNode }) {
  return <View style={s.grid}>{children}</View>;
}

export function SettingsGridCard({
  glyph, title, copy, onPress, disabled,
}: {
  glyph: string; title: string; copy: string; onPress: () => void; disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.card, disabled && s.cardDisabled, pressed && s.pressed]}
    >
      <View style={s.icon}><Text style={s.iconText}>{glyph}</Text></View>
      <Text style={s.cardTitle}>{title}</Text>
      <Text style={s.cardCopy}>{copy}</Text>
      <Text style={s.arrow}>→</Text>
    </Pressable>
  );
}

const FALLBACK: NudgePreferences = {
  inboxEnabled: true, pushEnabled: true, emailEnabled: false,
  quietHoursEnabled: false, quietStartHour: 22, quietEndHour: 7,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",
  weeklyLimit: 3, mutedRuleKeys: [],
};

export function AdminNotificationControls({ scope }: { scope: "Circle" | "Club" }) {
  const [prefs, setPrefs] = useState<NudgePreferences | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    nudgeApi.preferences(FALLBACK)
      .then((value) => { if (active) setPrefs(value); })
      .catch(() => { if (active) setNotice("Notification controls are unavailable right now. Nothing was changed."); });
    return () => { active = false; };
  }, []);
  const save = async (next: NudgePreferences) => {
    if (!prefs || busy) return;
    const previous = prefs;
    setPrefs(next); setBusy(true); setNotice("");
    try {
      const result = await nudgeApi.savePreferences(next, FALLBACK);
      if (!result.saved) throw new Error("read-back mismatch");
      setPrefs(result.preferences);
      setNotice("Notification preferences saved and confirmed.");
    } catch {
      setPrefs(previous);
      setNotice("Preferences could not sync, so nothing changed. Check your connection and try again.");
    } finally { setBusy(false); }
  };
  const rows: { key: "pushEnabled" | "inboxEnabled" | "emailEnabled"; title: string; copy: string }[] = [
    { key: "pushEnabled", title: `${scope} admin push alerts`, copy: "Admin alerts on this device when action is needed." },
    { key: "inboxEnabled", title: "In-app inbox", copy: "Admin notices in your CoShares inbox." },
    { key: "emailEnabled", title: "Email notices", copy: "Admin notices by email." },
  ];
  return (
    <View style={s.panel}>
      <Text style={s.panelTitle}>{scope} admin notifications</Text>
      <Text style={s.panelCopy}>These controls sync to your CoShares account preferences and are confirmed before they count as saved.</Text>
      {rows.map((row) => (
        <View key={row.key} style={s.row}>
          <View style={s.rowBody}>
            <Text style={s.rowTitle}>{row.title}</Text>
            <Text style={s.rowCopy}>{row.copy}</Text>
          </View>
          <Switch
            value={Boolean(prefs?.[row.key])}
            disabled={!prefs || busy}
            onValueChange={(value) => { if (prefs) void save({ ...prefs, [row.key]: value }); }}
            trackColor={{ false: "#D8DCD5", true: colors.teal }}
            thumbColor={colors.white}
          />
        </View>
      ))}
      {!prefs && !notice ? <Text style={s.notice}>Loading notification preferences…</Text> : null}
      {notice ? <Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 20 },
  card: { width: "48%", minHeight: 185, borderRadius: 25, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, padding: 17 },
  cardDisabled: { opacity: 0.45 },
  pressed: { opacity: 0.78 },
  icon: { width: 44, height: 44, borderRadius: 15, backgroundColor: "#EAF4F0", alignItems: "center", justifyContent: "center" },
  iconText: { color: colors.teal, fontSize: 20, fontWeight: "900" },
  cardTitle: { color: colors.deepForest, fontSize: 16, fontWeight: "800", marginTop: 18 },
  cardCopy: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 5, paddingRight: 6 },
  arrow: { position: "absolute", right: 15, bottom: 12, color: colors.olive, fontSize: 22, fontWeight: "700" },
  panel: { borderRadius: 25, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, padding: 20, marginTop: 14 },
  panelTitle: { color: colors.deepForest, fontSize: 17, fontWeight: "800" },
  panelCopy: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 15, borderTopWidth: 1, borderTopColor: colors.border, marginTop: 6 },
  rowBody: { flex: 1 },
  rowTitle: { color: colors.deepForest, fontSize: 14, fontWeight: "700" },
  rowCopy: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 3 },
  notice: { color: colors.olive, fontSize: 12, lineHeight: 18, marginTop: 12 },
});
