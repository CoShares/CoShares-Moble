import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/theme/tokens";
import type { UpsellOffer } from "@/features/upsell/catalog";

// Quiet, luxurious upsell surface (Batch 17): ivory card, deep green type,
// generous spacing, one clear line of value, one button, easy dismiss.
// Inline by design — never an interruptive modal, never repeated nagging
// within a screen visit once dismissed.
export function UpsellCard({ offer, onPress, dismissible = true }: { offer: UpsellOffer; onPress?: () => void; dismissible?: boolean }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <View style={s.card}>
      <View style={s.top}>
        <Text style={s.eyebrow}>{offer.eyebrow}</Text>
        {dismissible ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Dismiss ${offer.title}`} onPress={() => setDismissed(true)} style={s.dismiss}>
            <Text style={s.dismissText}>×</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={s.title}>{offer.title}</Text>
      <Text style={s.copy}>{offer.copy}</Text>
      <View style={s.benefits}>
        {offer.benefits.map((benefit) => (
          <View key={benefit} style={s.benefitRow}>
            <Text style={s.benefitMark}>✓</Text>
            <Text style={s.benefitText}>{benefit}</Text>
          </View>
        ))}
      </View>
      {offer.priceLabel ? <Text style={s.price}>{offer.priceLabel}</Text> : null}
      <Pressable
        accessibilityRole="button"
        onPress={onPress ?? (() => router.push(offer.route as never))}
        style={({ pressed }) => [s.button, pressed && s.pressed]}
      >
        <Text style={s.buttonText}>{offer.ctaLabel}</Text>
        <Text style={s.buttonArrow}>→</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 28, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, padding: 22, marginBottom: 14 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  eyebrow: { color: colors.olive, fontSize: 9, fontWeight: "900", letterSpacing: 1.6 },
  dismiss: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  dismissText: { color: colors.muted, fontSize: 18, marginTop: -2 },
  title: { color: colors.deepForest, fontSize: 21, lineHeight: 27, fontWeight: "800", letterSpacing: -0.4, marginTop: 8 },
  copy: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 8 },
  benefits: { marginTop: 14, gap: 8 },
  benefitRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  benefitMark: { color: colors.leaf, fontSize: 12, fontWeight: "900" },
  benefitText: { color: colors.deepForest, fontSize: 13, fontWeight: "600" },
  price: { color: colors.olive, fontSize: 13, fontWeight: "800", marginTop: 16 },
  button: { minHeight: 54, borderRadius: 18, backgroundColor: colors.deepForest, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 19, marginTop: 16 },
  pressed: { opacity: 0.82 },
  buttonText: { color: colors.cream, fontSize: 13, fontWeight: "800" },
  buttonArrow: { color: colors.lime, fontSize: 18 },
});
