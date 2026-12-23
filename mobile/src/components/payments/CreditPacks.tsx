// Batch 22: one credit-pack row for Solo, Circle, and Club Coach. Every
// pack tap goes straight to that pack's Review & pay screen — never a
// detour through billing (Derrick, Dec 23).
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AI_CREDIT_PACKS } from "@/features/upsell/catalog";
import { creditPackRoute } from "@/features/upsell/membership";
import { colors } from "@/theme/tokens";

export function CreditPacks({ context }: { context: "Solo" | "Circle" | "Club" }) {
  return (
    <View>
      <Text style={s.title}>Buy credits</Text>
      <View style={s.packs}>
        {AI_CREDIT_PACKS.map((pack) => (
          <Pressable
            key={pack.credits}
            accessibilityRole="button"
            accessibilityLabel={`Review and pay for ${pack.credits} ${context} AI Coach credits for $${pack.price}`}
            onPress={() => router.push(creditPackRoute(pack.credits, context) as never)}
            style={({ pressed }) => [s.pack, pressed && s.pressed]}
          >
            <Text style={s.price}>${pack.price}</Text>
            <Text style={s.credits}>{pack.credits} credits</Text>
            <Text style={s.action}>Review & pay</Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.note}>
        {context} credit packs review before payment. No credits change until a purchase is verified.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  title: { color: colors.deepForest, fontSize: 16, fontWeight: "800", marginTop: 22, marginBottom: 12 },
  packs: { flexDirection: "row", gap: 10 },
  pack: { flex: 1, borderRadius: 22, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, paddingVertical: 18, paddingHorizontal: 8, alignItems: "center" },
  pressed: { opacity: 0.78 },
  price: { color: colors.deepForest, fontSize: 24, fontWeight: "900" },
  credits: { color: colors.muted, fontSize: 12, marginTop: 5 },
  action: { color: colors.olive, fontSize: 12, fontWeight: "800", marginTop: 12 },
  note: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 12 },
});
