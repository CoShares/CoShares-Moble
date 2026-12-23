// Batch 16: the shared Review & pay surface (Derrick's dues screenshots,
// CoShares palette) — order summary card, line items, service fee line,
// total due, note card, big full-width pay button, secure line.
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { money, type ReviewModel } from "@/payments/review";
import { colors } from "@/theme/tokens";

export function ReviewPay({
  model,
  busy,
  disabled,
  onPay,
  payDisabledReason,
}: {
  model: ReviewModel;
  busy?: boolean;
  disabled?: boolean;
  onPay: () => void;
  payDisabledReason?: string | null;
}) {
  const off = Boolean(busy || disabled);
  return (
    <View>
      <View style={s.card}>
        <View style={s.cardHead}>
          <Text style={s.cardTitle}>{model.title}</Text>
          {model.badge ? (
            <View style={s.badge}>
              <Text style={s.badgeText}>{model.badge}</Text>
            </View>
          ) : null}
        </View>
        {model.lines.map((line, index) => (
          <View key={`${line.label}-${index}`} style={s.line}>
            <View style={s.lineIcon}>
              <Text style={s.lineIconText}>◆</Text>
            </View>
            <View style={s.lineCopy}>
              <Text style={s.lineLabel}>{line.label}</Text>
              {line.detail ? <Text style={s.lineDetail}>{line.detail}</Text> : null}
            </View>
            {Number.isFinite(line.amount) ? <Text style={s.lineAmount}>{money(line.amount)}</Text> : null}
          </View>
        ))}
        {model.fee != null ? (
          <View style={s.feeRow}>
            <Text style={s.feeLabel}>{model.feeLabel ?? "Service fee"}</Text>
            <Text style={s.feeAmount}>{money(model.fee)}</Text>
          </View>
        ) : null}
        <View style={s.totalRow}>
          <Text style={s.totalLabel}>{model.totalLabel}</Text>
          {Number.isFinite(model.total) ? <Text style={s.totalAmount}>{money(model.total)}</Text> : null}
        </View>
      </View>
      <View style={s.note}>
        <Text style={s.noteText}>{model.note}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={model.payLabel}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={onPay}
        style={[s.pay, off && s.payOff]}
      >
        {busy ? (
          <ActivityIndicator color={colors.cream} />
        ) : (
          <Text style={s.payText}>{model.payLabel}</Text>
        )}
      </Pressable>
      {payDisabledReason ? <Text style={s.reason}>{payDisabledReason}</Text> : null}
      <Text style={s.secure}>{model.secureLine}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 24, overflow: "hidden" },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  cardTitle: { color: colors.deepForest, fontSize: 17, fontWeight: "800" },
  badge: { backgroundColor: "#F0EEE6", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  badgeText: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  line: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  lineIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: "#EEF3E6", alignItems: "center", justifyContent: "center" },
  lineIconText: { color: colors.olive, fontSize: 15 },
  lineCopy: { flex: 1 },
  lineLabel: { color: colors.deepForest, fontSize: 15, fontWeight: "700", lineHeight: 20 },
  lineDetail: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 3 },
  lineAmount: { color: colors.deepForest, fontSize: 15, fontWeight: "800" },
  feeRow: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  feeLabel: { color: colors.muted, fontSize: 14 },
  feeAmount: { color: colors.deepForest, fontSize: 14, fontWeight: "700" },
  totalRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 18, backgroundColor: "#FAF8F1" },
  totalLabel: { color: colors.deepForest, fontSize: 16, fontWeight: "800" },
  totalAmount: { color: colors.forest, fontSize: 30, fontWeight: "900", letterSpacing: -0.5 },
  note: { backgroundColor: "#F0EEE6", borderRadius: 20, padding: 18, marginTop: 16 },
  noteText: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  pay: { minHeight: 62, borderRadius: 20, backgroundColor: colors.deepForest, alignItems: "center", justifyContent: "center", marginTop: 22, paddingHorizontal: 20 },
  payOff: { opacity: 0.45 },
  payText: { color: colors.cream, fontSize: 17, fontWeight: "900" },
  reason: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 12 },
  secure: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 14 },
});
