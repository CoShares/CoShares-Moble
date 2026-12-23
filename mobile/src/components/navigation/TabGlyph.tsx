import { StyleSheet, View } from "react-native";

type GlyphName = "dashboard" | "social";

export function TabGlyph({ name, color, focused }: { name: GlyphName; color: string; focused: boolean }) {
  if (name === "dashboard") {
    return <View style={[styles.grid, focused && styles.focused]}>{[0, 1, 2, 3].map(cell => <View key={cell} style={[styles.square, { borderColor: color }, focused && { backgroundColor: color }]} />)}</View>;
  }
  if (name === "social") {
    return <View style={[styles.bubble, { borderColor: color }, focused && { backgroundColor: color }]}><View style={[styles.tail, { borderColor: color }, focused && { backgroundColor: color }]} /></View>;
  }
  return null;
}

const styles = StyleSheet.create({
  focused: { transform: [{ scale: 1.04 }] },
  grid: { width: 23, height: 23, flexDirection: "row", flexWrap: "wrap", gap: 3 },
  square: { width: 10, height: 10, borderRadius: 3, borderWidth: 1.7 },
  bubble: { width: 23, height: 20, borderWidth: 1.8, borderRadius: 9 },
  tail: { position: "absolute", width: 7, height: 7, borderLeftWidth: 1.8, borderBottomWidth: 1.8, bottom: -4, left: 3, transform: [{ rotate: "-18deg" }] },
});
